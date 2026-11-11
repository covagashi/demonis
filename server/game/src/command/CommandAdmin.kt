/*
Versión: 1.0.114
Author: Demonis contributor
Script/File: CommandAdmin.java
Descripción: Procesa los commandes administrador y válido los demandes de spawn de monstruos antes Creación del grupo.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package command
import area.SubArea
import area.map.GameCase
import area.map.GameMap
import area.map.entity.MountPark
import area.map.labyrinth.Gladiatrool
import area.map.labyrinth.Hotomani
import client.Account
import client.Player
import command.administration.AdminUser
import command.administration.Command
import command.administration.Group
import common.Formulas
import common.SocketManager
import database.Database
import entity.Collector
import entity.monster.Monster
import entity.monster.Monster.MobGrade
import entity.monster.Monster.MobGroup
import entity.mount.Mount
import entity.npc.Npc
import entity.npc.NpcTemplate
import entity.pet.PetEntry
import exchange.ExchangeClient
import fight.Challenge
import fight.Fight
import fight.spells.Effect
import fight.spells.Spell
import fight.spells.SpellGrade
import feature.modernclass.ModernClassRegistry
import game.GameClient
import game.GameServer
import game.action.ExchangeAction
import game.scheduler.entity.WorldSave
import game.world.World
import guild.GuildMember
import job.JobStat
import kernel.Config
import kernel.Constant
import kernel.Main
import `object`.GameObject
import `object`.ObjectSet
import `object`.ObjectTemplate
import org.apache.commons.lang3.ArrayUtils
import other.Action
import quest.Quest
import quest.QuestPlayer
import quest.QuestStep
import util.lang.Lang
import java.util.*
import java.util.Map.Entry
import org.slf4j.LoggerFactory
import client.getMetierByID
import client.learnJob
import client.addHonor
import client.getGrade
import client.modifAlignement
import client.isInPrison
import client.teleport
import client.teleportD
import client.teleportWithFollowers
import client.warpToSavePos
import client.addSpellPoint
import client.learnSpell
import client.removeAllsToniques
import client.setFullMorph
import client.unsetFullMorph
import client.addObjet
import client.deleteItem
import client.getEquippedObjects
import client.addXp
import client.levelUp
import client.setMascotte
import client.DialogTimer
import client.resetVars
import client.setAlive
import client.addStaticEmote
import client.getQuestPersoByQuest
import client.haveTitrebyID
import client.setAllTitle
import fight.cast
import fight.endFight
import fight.leftFight

private val log = LoggerFactory.getLogger("command.CommandAdmin")

class CommandAdmin(player: Player) : AdminUser(player) {
    companion object {
    private fun getCellJail(): Int {
        when ((Formulas.random.nextInt(4) + 1).toInt()) {
            1 -> {
                return 148
            }
            2 -> {
                return 156
            }
            3 -> {
                return 380
            }
            4 -> {
                return 388
            }
            else -> {
                return 148
            }
        }
    }

    private fun returnClasse(id: Int): String {
        when (id) {
            Constant.CLASS_FECA -> {
                return "Fec"
            }
            Constant.CLASS_OSAMODAS -> {
                return "Osa"
            }
            Constant.CLASS_ENUTROF -> {
                return "Enu"
            }
            Constant.CLASS_SRAM -> {
                return "Sra"
            }
            Constant.CLASS_XELOR -> {
                return "Xel"
            }
            Constant.CLASS_ECAFLIP -> {
                return "Eca"
            }
            Constant.CLASS_ENIRIPSA -> {
                return "Eni"
            }
            Constant.CLASS_IOP -> {
                return "Iop"
            }
            Constant.CLASS_CRA -> {
                return "Cra"
            }
            Constant.CLASS_SADIDA -> {
                return "Sad"
            }
            Constant.CLASS_SACRIEUR -> {
                return "Sac"
            }
            Constant.CLASS_PANDAWA -> {
                return "Pan"
            }
            else -> {
                return "Unk"
            }
        }
    }
    }





    override fun apply(packet: String) {
        var msg = packet.substring(2)
        var infos = java.util.regex.Pattern.compile(" ").split(msg)
        if (infos.size == 0) return
        var command = infos[0]
        try {
            var groupe = this.getPlayer().getGroupe()
            if (groupe == null) {
                World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"KICK : Intento de lanzar comando admin en juego '"+ msg+"' .",this.getPlayer() )
                this.getClient()!!.kick()
                return
            }
            if (!groupe.haveCommand(command)) {
                this.sendMessage("¡Comando inválido!")
                return
            }
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_LOG!!,"Lancement de commande admin en jeu '"+ msg+"' .",this.getPlayer() )
            this.command(command, infos, msg)
        } catch (e: Exception) {
            log.info("Error " +msg + " " + e.message)
        }
    }

    fun command(command: String, infos: Array<String>, msg: String) {
        var infos = infos
        if (command.equals("CHALL", ignoreCase = true))
        {
            var challenge = Challenge(this.getPlayer().getFight(), (infos[1]).toInt(), 0, 0)
            this.getPlayer().getFight().getAllChallenges().put((infos[1]).toInt(), challenge)
            challenge.fightStart()
            SocketManager.GAME_SEND_CHALLENGE_FIGHT(this.getPlayer().getFight(), 1, challenge.parseToPacket())
            return
        } else if (command.equals("HELP", ignoreCase = true))
        {
            var cmd = if (infos.size == 2) infos[1] else ""
            if (cmd.equals("", ignoreCase = true)) {
                this.sendMessage("\nActualmente tienes el grupo GM " + this.getPlayer().getGroupe()?.name + ".\nComandos disponibles :\n")
                for (commande in this.getPlayer().getGroupe()?.getCommands() ?: return) {
                    var args = if ((commande!!.getArguments()[1] != null && !commande.getArguments()[1]!!.equals("", ignoreCase = true))) (" + " + commande.getArguments()[1]) else ("")
                    var desc = if ((commande!!.getArguments()[2] != null && !commande.getArguments()[2]!!.equals("", ignoreCase = true))) (commande.getArguments()[2]) else ("")
                    this.sendMessage("<u>" + commande!!.getArguments()[0] + args + "</u> - " + desc)
                }
            } else {
                this.sendMessage("\nActualmente tienes el grupo GM " + this.getPlayer().getGroupe()?.name + ".\nComandos buscados :\n")
                for (commande in this.getPlayer().getGroupe()?.getCommands() ?: return) {
                    if (commande!!.getArguments()[0].contains(cmd.uppercase())) {
                        var args = if ((commande!!.getArguments()[1] != null && !commande.getArguments()[1]!!.equals("", ignoreCase = true))) (" + " + commande.getArguments()[1]) else ("")
                        var desc = if ((commande!!.getArguments()[2] != null && !commande.getArguments()[2]!!.equals("", ignoreCase = true))) (commande.getArguments()[2]) else ("")
                        this.sendMessage("<u>" + commande!!.getArguments()[0] + args + "</u> - " + desc)
                    }
                }
            }
            return
        } else if (command.equals("ONLINE", ignoreCase = true))
        {
                 var perso: Player? = this.getPlayer()
                if (infos.size > 1) {//Si se especifica un nombre de personaje
                    try {
                        perso = World.world.getPlayerByName(infos[1])
                    } catch (e: Exception) {
                        // ok
                    }
                    if (perso == null) {
                        this.sendMessage("El personaje no ha sido encontrado")
                        return
                    }
                }
                if (perso!!.getGameClient() != null)
                    perso!!.getGameClient().kick()
                perso!!.setOnline(false)
                perso!!.resetVars()
                Database.getStatics().playerData.update(perso!!)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso!!.getCurMap(), perso!!.getId().toLong())
                World.world.unloadPerso(perso!!)
                Database.getStatics().playerData.load(perso!!.getId())
                World.world.ReassignAccountToChar(perso!!.getAccount())
                var str = "El jugador " + perso!!.getName() + " ha sido reiniciado (variables restablecidas)."
                this.sendMessage(str)
                return

        } else if (command.equals("ANAME", ignoreCase = true))
        {
            infos = java.util.regex.Pattern.compile(" ").split(msg,  2)
            var prefix = "<b><a href='asfunction:onHref,ShowPlayerPopupMenu," + this.getPlayer().getName() + "'>[" + this.getPlayer().getGroupe()?.name + "] " + this.getPlayer().getName() + "</a></b>"
            if(infos.size > 1) {
                var suffix = infos[1]
                if (suffix.contains("<") && (!suffix.contains(">") || !suffix.contains("</"))) // Se no hay baliza fermante
                    suffix = suffix.replace("<", "").replace(">", "")
                if (suffix.contains("<") && suffix.contains(">") && !suffix.contains("</")) // Se no hay baliza fermante
                    suffix = suffix.replace("<", "").replace(">", "")
                SocketManager.GAME_SEND_Im_PACKET_TO_ALL("116;" + prefix + "~" + suffix)
            }
            return
        } else if (command.equals("GETUNKNOWOBJECT", ignoreCase = true)) {
            var perso: Player? = this.getPlayer()
            var objCOll = GameObject.getunkownOriginObject()
            var mess: String? = null

            for (entry in objCOll) {
                mess = "" + entry.getGuid() + " || " + entry.getTemplate().getName() + " || " + entry.getQuantity()
                this.sendMessage(mess)!!
            }

            this.sendMessage("Hay : " + objCOll.size + " objetos no encontrados.\n")
            mess = "=========== "
            this.sendMessage(mess)
            return
        }
        else if (command.equals("SENDOBJECT", ignoreCase = true)) {
            var perso: Player? = this.getPlayer()
            var objCOll = GameObject.getunkownOriginObject()
            var mess: String? = null

            for (entry in objCOll) {
                mess = "" + entry.getGuid() + " || " + entry.getTemplate().getName() + " || " + entry.getQuantity()
                this.sendMessage(mess)!!
            }

            this.sendMessage("Hay : " + objCOll.size + " objetos no encontrados.\n")
            mess = "=========== "
            this.sendMessage(mess)
            return
        }
        else if (command.equals("WHOGOT", ignoreCase = true)) {
            var perso: Player? = this.getPlayer()
            var objCOll = GameObject.getunkownOriginObject()
            var mess: String? = null

            for (entry in objCOll) {
                mess = "" + entry.getGuid() + " || " + entry.getTemplate().getName() + " || " + entry.getQuantity()
                this.sendMessage(mess)!!
            }

            this.sendMessage("Hay : " + objCOll.size + " objetos no encontrados.\n")
            mess = "=========== "
            this.sendMessage(mess)
            return
        }
        else if (command.equals("GONAME", ignoreCase = true)
                || command.equals("JOIN", ignoreCase = true)
                || command.equals("join", ignoreCase = true)
                || command.equals("GON", ignoreCase = true))
        {
            var P = World.world.getPlayerByName(infos[1])
            if (P == null) {
                var str = "El personaje de destino no existe."
                this.sendMessage(str)
                return
            }
            var mapID = P.getCurMap().getId()
            var cellID = P.getCurCell()!!.getId()
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje a teletransportar no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
                if (perso.getFight() != null) {
                    var str = "El objetivo a teletransportar está en combate."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.teleport(mapID, cellID)
            var str = "El jugador " + perso!!.getName() + " ha sido teletransportado a " + P.getName() + "."
            this.sendMessage(str)
            return
        } else if (command.equals("KICKFIGHT", ignoreCase = true))
        {
            var P = World.world.getPlayerByName(infos[1])
            if (P == null || P.getFight() == null) {
                this.sendMessage("El personaje no ha sido encontrado o no está en combate.")
                return
            }
            SocketManager.GAME_SEND_GV_PACKET(P)
            if (P.getFight() != null) {
                P.getFight().leftFight(P, null)
                P.setFight(uncheckedCast<Fight>(null))
            }
            SocketManager.GAME_SEND_GV_PACKET(P)
            this.sendMessage("El personaje " + P.getName() + " ha sido expulsado de su combate.")
            return
        } else if (command.equals("DEBUG", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 1)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[1])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
                if (perso.getFight() != null) {
                    var str = "El objetivo está en combate."
                    this.sendMessage(str)
                    return
                }
            } else {
                return
            }
            perso.warpToSavePos()
            var str = "El jugador " + perso.getName() + " ha sido teletransportado a su punto de guardado."
            this.sendMessage(str)
            return
        } else if (command.equals("JOBLEFT", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            try {
                perso = World.world.getPlayerByName(infos[1])
            } catch (e: Exception) {
                // ok
            }
            if (perso == null)
                perso = this.getPlayer()
            perso.setDoAction(false)
            perso.setExchangeAction(null)
            this.sendMessage("La acción de oficio ha sido anulada.")
            return
        } else if (command.equals("WHO", ignoreCase = true))
        {
            var mess = "\n<u>Lista de jugadores en línea :</u>"
            this.sendMessage(mess)
            var i = 0
            for (player in World.world.getOnlinePlayers()) {
                if (i == 30)
                    break
                if (player == null)
                    continue
                i++
                mess = player.getName() + " (" + player.getId() + ") "
                mess += returnClasse(player.getClasse())
                mess += " "
                mess += (if (player.getSexe() == 0) "M" else "F") + " "
                mess += player.getLevel().toString() + " "
                mess += player.getCurMap().getId().toString() + "(" + player.getCurMap().getX() + "/" + player.getCurMap().getY() + ") "
                mess += if (player.getFight() == null) "" else "Combate "
                mess += player.getAccount().currentIp
                this.sendMessage(mess)
            }

            if (GameServer.getClients().size - 30 > 0) {
                mess = "Y " + (GameServer.getClients().size - 30) + " personajes más"
                this.sendMessage(mess)
            }
            mess = "\n"
            this.sendMessage(mess)
            return
        } else if (command.equals("WHOALL", ignoreCase = true))
        {
            var mess = "\n<u>Lista de jugadores en línea :</u>"
            this.sendMessage(mess)
            for (client in GameServer.getClients()) {
                var player = client.getPlayer()
                if (player == null)
                    continue
                mess = player.getName() + " (" + player.getId() + ") "
                mess += returnClasse(player.getClasse())
                mess += " "
                mess += (if (player.getSexe() == 0) "M" else "F") + " "
                mess += player.getLevel().toString() + " "
                mess += player.getCurMap().getId().toString() + "(" + player.getCurMap().getX() + "/" + player.getCurMap().getY() + ") "
                mess += if (player.getFight() == null) "" else "Combate "
                mess += player.getAccount().currentIp
                this.sendMessage(mess)
            }
            mess = "\n"
            this.sendMessage(mess)
            return
        } else if (command.equals("WHOFIGHT", ignoreCase = true))
        {
            var mess = ""
            this.sendMessage("\n<u>Lista de jugadores en línea y en combate :</u>")
            for (client in GameServer.getClients()) {
                var player = client.getPlayer()
                if (player == null)
                    continue
                if (player.getFight() == null)
                    continue
                mess = player.getName() + " (" + player.getId() + ") "
                mess += returnClasse(player.getClasse())
                mess += " "
                mess += (if (player.getSexe() == 0) "M" else "F") + " "
                mess += player.getLevel().toString() + " "
                mess += player.getCurMap().getId().toString() + "(" + player.getCurMap().getX() + "/" + player.getCurMap().getY() + ") "
                mess += if (player.getFight() == null) "" else "Combate "
                mess += player.getAccount().currentIp
                this.sendMessage(mess)
            }
            if (mess.equals("", ignoreCase = true)) {
                this.sendMessage("Ningún jugador en combate.")
            } else {
                mess = "\n"
                this.sendMessage(mess)
            }
            return
        } else if (command.equals("NAMEGO", ignoreCase = true)
                || command.equals("NGO", ignoreCase = true))
        {
            var perso = World.world.getPlayerByName(infos[1])
            if (perso == null) {
                var str = "El personaje a teletransportar no existe."
                this.sendMessage(str)
                return
            }
            if (perso.getFight() != null) {
                var str = "El personaje a teletransportar está en combate."
                this.sendMessage(str)
                return
            }
            var P: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                P = World.world.getPlayerByName(infos[2])
                if (P == null) {
                    var str = "El personaje de destino no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            if (P!!.isOnline()) {
                var mapID = P.getCurMap().getId()
                var cellID = P.getCurCell()!!.getId()
                perso!!.teleport(mapID, cellID)
                var str = "El jugador " + perso.getName() + " ha sido teletransportado a " + P.getName() + "."
                this.sendMessage(str)
            } else {
                var str = "El jugador " + P.getName() + " no está en línea."
                this.sendMessage(str)
            }
            return
        } else if (command.equals("TP", ignoreCase = true))
        {
            var mapID: Short = 0
            var cellID: Int = 0
            var playerNameIndex: Int = 0
            try {
                if (infos.size < 2) {
                    this.sendMessage("Uso : TP <mapID> <cellID> [personaje] o TP <mapID>,<cellID> [personaje].")
                    return
                }

                if (infos[1].contains(",")) {
                    var position = java.util.regex.Pattern.compile(",").split(infos[1],  2)
                    if (position.size != 2) {
                        this.sendMessage("Uso : TP <mapID> <cellID> [personaje] o TP <mapID>,<cellID> [personaje].")
                        return
                    }

                    mapID = (position[0].trim()).toShort()
                    cellID = (position[1].trim()).toInt()
                    playerNameIndex = 2
                } else {
                    if (infos.size < 3) {
                        this.sendMessage("Uso : TP <mapID> <cellID> [personaje] o TP <mapID>,<cellID> [personaje].")
                        return
                    }

                    mapID = (infos[1].trim()).toShort()
                    cellID = (infos[2].trim()).toInt()
                    playerNameIndex = 3
                }
            } catch (e: NumberFormatException) {
                this.sendMessage("MapID o cellID inválido.")
                return
            }

            var destinationMap = World.world.getMap(mapID)
            if (destinationMap == null) {
                this.sendMessage("MapID inválido.")
                return
            }

            if (cellID <= -1) {
                cellID = destinationMap.getRandomFreeCellId()
            }

            if (cellID < 0 || destinationMap.getCase(cellID) == null) {
                this.sendMessage("cellID inválido.")
                return
            }

            var perso: Player? = this.getPlayer()
            if (infos.size > playerNameIndex) {
                perso = World.world.getPlayerByName(infos[playerNameIndex])
                if (perso == null || perso.getFight() != null) {
                    this.sendMessage("El personaje no ha sido encontrado o está en combate.")
                    return
                }

                if (!perso.isOnline()) {
                    perso.setCurMap(destinationMap)
                    perso.setCurCell(destinationMap.getCase(cellID))
                }
            }

            try {
                perso!!.teleportWithFollowers(this.getPlayer(), mapID, cellID)
                var str = "El jugador " + perso!!.getName() + " ha sido teletransportado."
                this.sendMessage(str)
            } catch (e: Exception) {
                this.sendMessage("Teletransporte imposible : " + e.message)
            }
            return
        } else if (command.equals("SIZE", ignoreCase = true))
        {
            var size = -1
            try {
                size = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }
            if (size == -1) {
                var str = "Tamaño inválido."
                this.sendMessage(str)
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.set_size(size)
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso!!.getCurMap(), perso!!.getId().toLong())
            SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(perso!!.getCurMap(), perso)
            var str = "El tamaño del jugador " + perso!!.getName() + " ha sido modificado."
            this.sendMessage(str)
            return
        } else if (command.equals("FREEZE", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 1) {
                perso = World.world.getPlayerByName(infos[1])
            }
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }
            if (perso.getBlockMovement())
                this.sendMessage("El jugador ya no está bloqueado.")
            else
                this.sendMessage("El jugador está bloqueado.")
            perso.setBlockMovement(!perso.getBlockMovement())
            return
        } else if (command.equals("BLOCKMAP", ignoreCase = true))
        {
            var i = -1
            try {
                i = ((infos[1]).toShort()).toInt()
            } catch (e: Exception) {
                // ok
            }
            if (i == 0) {
                Main.INSTANCE.mapAsBlocked = false
                this.sendMessage("Mapa desbloqueado.")
            } else if (i == 1) {
                Main.INSTANCE.mapAsBlocked = true
                this.sendMessage("Mapa bloqueado.")
            } else {
                this.sendMessage("Sin información.")
            }
            return
        } else if (command.equals("BLOCKFIGHT", ignoreCase = true))
        {
            var i = -1
            try {
                i = ((infos[1]).toShort()).toInt()
            } catch (e: Exception) {
                // ok
            }
            if (i == 0) {
                Main.INSTANCE.fightAsBlocked = false
                for (player in World.world.getOnlinePlayers())
                    player.sendServerMessage(Lang.get(player, 15))
                this.sendMessage("Los combates han sido desbloqueados.")
            } else if (i == 1) {
                Main.INSTANCE.fightAsBlocked = true
                for (player in World.world.getOnlinePlayers())
                    player.sendServerMessage(Lang.get(player, 14))
                this.sendMessage("Los combates han sido bloqueados.")
            } else {
                this.sendMessage("Sin información.")
            }
            return
        } else if (command.equals("MUTE", ignoreCase = true))
        {
            var player: Player? = null
            var name: String? = null
            var time: Short = 0
            try {
                name = infos[1]
                if(name.equals("*")) {
                    CommandPlayer.canalMute = !CommandPlayer.canalMute
                    this.sendSuccessMessage("El canal principal ha sido " + (if (CommandPlayer.canalMute) "closed." else "opened."))
                    return
                }

                time = (infos[2]).toShort()
            } catch (e: Exception) {
                this.sendErrorMessage("¡El nombre/tiempo introducido no es válido! (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            player = World.world.getPlayerByName(name)
            if (player == null || time <= 0) {
                this.sendErrorMessage("El jugador no fue encontrado|el tiempo es negativo. (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            if (player.getAccount() == null) {
                this.sendErrorMessage("No se ha encontrado la cuenta del jugador, verifica el nombre.")
                return
            }

            player.getAccount().mute(time, this.getPlayer().getName())
            this.sendSuccessMessage("Has silenciado al jugador " + player.getName() + " durante " + time + " minuto(s) efectivos para todos los jugadores de esta cuenta !")
            if (!player.isOnline())
                this.sendErrorMessage("El jugador no está conectado, ¿seguro que es el jugador correcto?")
            return
        } else if (command.equals("MUTEIP", ignoreCase = true))
        {
            var player: Player? = null
            var name: String? = null
            var time: Short = 0
            try {
                name = infos[1]
                time = (infos[2]).toShort()
            } catch (e: Exception) {
                this.sendErrorMessage("¡El nombre/tiempo introducido no es válido! (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            player = World.world.getPlayerByName(name)
            if (player == null || time <= 0) {
                this.sendErrorMessage("El jugador no fue encontrado|el tiempo es negativo. (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            if (player.getAccount() == null) {
                this.sendErrorMessage("No se ha encontrado la cuenta del jugador, verifica el nombre.")
                return
            }

            var ip = player.getAccount().lastIP
            if (ip.equals("", ignoreCase = true)) {
                this.sendErrorMessage("El servidor no tiene ninguna IP de esta cuenta, verifica otra cuenta.")
                return
            }

            World.world.getAccountsByIp(ip).values.stream().filter { account -> account != null && account.lastIP.equals(ip, ignoreCase = true) }.forEach { account -> 
                account.mute(time, this.getPlayer().getName())
                if (account.currentPlayer != null)
                    this.sendMessage("Has silenciado la cuenta " + account.name + ".") }
            this.sendSuccessMessage("Todas las cuentas de la IP (" + ip + ") have been mute for " + time + " minute(s) successfully !")
            return
        } else if (command.equals("UNMUTEIP", ignoreCase = true))
        {
            var player: Player? = null
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                this.sendErrorMessage("¡El nombre/tiempo introducido no es válido! (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            player = World.world.getPlayerByName(name)
            if (player == null) {
                this.sendErrorMessage("El jugador no fue encontrado|el tiempo es negativo. (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            if (player.getAccount() == null) {
                this.sendErrorMessage("No se ha encontrado la cuenta del jugador, verifica el nombre.")
                return
            }

            var ip = player.getAccount().lastIP
            if (ip.equals("", ignoreCase = true)) {
                this.sendErrorMessage("El servidor no tiene ninguna IP de esta cuenta, verifica otra cuenta.")
                return
            }

            World.world.getAccountsByIp(ip).values.stream().filter { account -> account != null && account.lastIP.equals(ip, ignoreCase = true) }.forEach { account -> 
                account.unMute()
                if (account.currentPlayer != null)
                    this.sendMessage("La cuenta " + account.name + " is free to talk.") }
            this.sendSuccessMessage("Todas las cuentas de la IP (" + ip + ") pueden volver a hablar correctamente !")
            return
        } else if (command.equals("UNMUTE", ignoreCase = true))
        {
            var player: Player? = null
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                this.sendErrorMessage("¡El nombre/tiempo introducido no es válido! (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            player = World.world.getPlayerByName(name)
            if (player == null) {
                this.sendErrorMessage("El jugador no fue encontrado|el tiempo es negativo. (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                return
            }

            if (player.getAccount() == null) {
                this.sendErrorMessage("No se ha encontrado la cuenta del jugador, verifica el nombre.")
                return
            }

            player.getAccount().unMute()
            this.sendSuccessMessage("Has quitado el silencio al jugador " + player.getName() + " efectivo para todos los jugadores de esta cuenta.")
            if (!player.isOnline())
                this.sendErrorMessage("El jugador no está conectado, ¿seguro que es el jugador correcto?")
            return
        } else if (command.equals("MUTEMAP", ignoreCase = true))
        {
            if (this.getPlayer().getCurMap() == null)
                return
            this.getPlayer().getCurMap().mute()
            var mess = ""
            if (this.getPlayer().getCurMap().isMute())
                mess = "Acabas de mutear el MAPA."
            else
                mess = "Acabas de desmutear el MAPA."
            this.sendMessage(mess)
            return
        } else if (command.equals("KICK", ignoreCase = true))
        {
            /*
            1 : Tu es quedado demasiado longtemps inactivo.
            2 : Tu personaje a alcanza el nivel máximo autorizado
            3 : Para de razones de mantenimiento, el servidor va a ser cortado de aquí algunos minutos.
            4 : Vuestro conexión a sido coupée para de razones de mantenimiento.
            5 : Retry connection (Sí o No)
            6 : El número de objetos para este inventario es ya alcanza.
            7 : Esta operación no es autorizada aquí.
            8 : Este objetn 'ya no es disponible.
             */

            var player: Player? = null
            var name: String? = null
            var reason = ""

            try {
                name = infos[1]
            } catch (ignored: Exception) {
                this.sendErrorMessage("¡Debes indicar el nombre del jugador!")
                return
            }

            try {
                reason = msg.substring(infos[0].length + infos[1].length + 1)
            } catch (ignored: Exception) {}

            player = World.world.getPlayerByName(name)
            if (player == null) {
                this.sendErrorMessage("¡El nombre del jugador es inválido/inexistente!")
                return
            }

            if (player.isOnline()) {
                if (reason.isEmpty()) {
                    player.send("M018|" + this.getPlayer().getName() + ";")
                } else {
                    player.send("M018|" + this.getPlayer().getName() + ";<br>" + reason)
                }
                player.getGameClient().kick()
                this.sendSuccessMessage("El jugador ha sido expulsado correctamente.")
            } else {
                this.sendErrorMessage("El jugador no está conectado, verifica el nombre.")
            }
            return
        } else if (command.equals("JAIL", ignoreCase = true))
        {
            var mapID: Short = 666
            var cellID = getCellJail()
            if (((((mapID).toInt()).toInt()).toInt()).toInt() == -1 || (cellID).toInt() == -1 || World.world.getMap(mapID.toShort()) == null) {
                var str = "MapID o cellID inválido."
                if (((cellID).toInt()).toInt() == -1)
                    str = "cellID inválido."
                else
                    str = "MapID inválido."
                this.sendMessage(str)
                return
            }
            if (World.world.getMap(mapID)!!.getCase(cellID) == null) {
                var str = "cellID inválido."
                this.sendMessage(str)
                return
            }
            try {
                if (infos.size > 1)//Si se especifica un nombre de personaje
                {
                    var perso = World.world.getPlayerByName(infos[1])
                    if (perso!!.getGroupe() != null) {
                        var str = "Está prohibido encarcelar a un personaje con derechos."
                        this.sendMessage(str)
                        return
                    }
                    if (perso == null || perso.getFight() != null) {
                        var str = "El personaje no ha sido encontrado o está en combate."
                        this.sendMessage(str)
                        return
                    }
                    if (perso.isOnline())
                        perso.teleport(mapID, cellID)
                    else
                        perso.teleportD(mapID, cellID)
                    var str = "El jugador " + perso.getName() + " ha sido teletransportado a la cárcel."
                    this.sendMessage(str)
                }
            } catch (e: Exception) {
                this.sendMessage("No encontrado.")
                // ok
                return
            }
            return
        } else if (command.equals("UNJAIL", ignoreCase = true))
        {
            var perso = World.world.getPlayerByName(infos[1])
            if (perso == null || perso.getFight() != null) {
                var str = "El personaje no ha sido encontrado o está en combate."
                this.sendMessage(str)
                return
            }
            if (infos.size > 1 && perso.isInPrison())//Si se especifica un nombre de personaje
            {
                perso.warpToSavePos()
                var str = "El jugador " + perso.getName() + " ha sido teletransportado a su punto de guardado."
                this.sendMessage(str)
                return
            }
            return
        } else if (command.equals("BAN", ignoreCase = true))
        {
            var player = World.world.getPlayerByName(infos[1])
            var days = 0
            try {
                days = ((infos[2]).toShort()).toInt()
            } catch (ignored: Exception) {
                this.sendMessage("No has introducido un valor de días (duración del baneo); el valor por defecto es ilimitado.")
            }

            if (player == null) {
                this.sendErrorMessage("No se ha encontrado al jugador, verifica el nombre.")
                return
            }
            if (player.getAccount() == null)
                Database.getStatics().accountData.load(player.getAccID())
            if (player.getAccount() == null) {
                this.sendErrorMessage("No se ha encontrado la cuenta del jugador, contacta con un supervisor.")
                return
            }

            player.getAccount().banned = true
            Database.getStatics().accountData.updateBannedTime(player.getAccount(), System.currentTimeMillis() + 86400000 * days)
            if (player.getFight() == null) {
                if (player.getGameClient() != null)
                    player.getGameClient().kick()
            } else {
                SocketManager.send(player, "Im1201;" + this.getPlayer().getName())
            }
            this.sendSuccessMessage("Has expulsado y baneado al jugador " + player.getName() + "(Acc: " + player.getAccount().name + ") for " + (if (days == 0) "unlimited" else days) + " day(s).")
            return
        } else if (command.equals("BANACCOUNT", ignoreCase = true))
        {
            var mess = "La cuenta es inencontrable"
            var A = ""
            try {
                A = infos[1]
            } catch (e: Exception) {
                // ok
            }
            if (A.equals("", ignoreCase = true)) {
                this.sendMessage("Hace falta el nombre de cuenta.")
                return
            }
            for (account in World.world.getAccounts()) {
                if (account == null)
                    continue
                if (!account.name.equals(A, ignoreCase = true))
                    continue
                account.banned = true
                Database.getStatics().accountData.update(account)
                mess = "Has baneado la cuenta " + A
                var p = account.currentPlayer
                if (p != null) {
                    if (p.isOnline) {
                        mess += " cuyo jugador es " + p.name
                        if (p.fight == null) {
                            if (p.gameClient != null)
                                p.gameClient.kick()
                        } else {
                            SocketManager.send(p, "Im1201;" + this.getPlayer().getName())
                        }
                    }
                }
            }
            this.sendMessage(mess + ".")
            return
        } else if (command.equals("BANBYID", ignoreCase = true))
        {
            var ID = -1
            var mess = "No se encontró ningún personaje."
            try {
                ID = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (ID <= 0) {
                this.sendMessage("Se necesita una IP.")
                return
            }
            for (player in World.world.getPlayers()) {
                if (player == null)
                    continue
                if (player.getId() == ID) {
                    if (player.getAccount() == null)
                        Database.getStatics().accountData.load(player.getAccID())
                    if (player.getAccount() == null) {
                        this.sendMessage("El personaje no tiene cuenta.")
                        if (player.getGameClient() != null)
                            player.getGameClient().kick()
                        return
                    }
                    player.getAccount().banned = true
                    Database.getStatics().accountData.update(player.getAccount())
                    if (player.getFight() == null) {
                        if (player.getGameClient() != null)
                            player.getGameClient().kick()
                    } else {
                        SocketManager.send(player, "Im1201;" + this.getPlayer().getName())
                    }
                    mess = "Has baneado " + player.getName() + "."
                }
            }
            this.sendMessage(mess)
            return
        } else if (command.equals("BANBYIP", ignoreCase = true))
        {
            var IP = ""
            try {
                IP = infos[1]
            } catch (e: Exception) {
                // ok
            }

            if (IP.equals("", ignoreCase = true)) {
                this.sendMessage("Se necesita una IP.")
                return
            }
            for (entry in World.world.getAccountsByIp(IP).entries) {
                var a = entry.value
                if (a == null)
                    continue
                if (!a.lastIP.equals(IP, ignoreCase = true))
                    continue
                a.banned = true
                Database.getStatics().accountData.update(a)
                this.sendMessage("La cuenta " + a.name!! + " ha sido baneada.")
                if (a.isOnline()) {
                    var gc = a.gameClient
                    if (gc == null)
                        continue
                    this.sendMessage("El jugador " + gc.player!!.getName() + " ha sido expulsado.")
                    gc.kick()
                }
            }
            ExchangeClient.INSTANCE!!.send("SB" + IP)
            if (Database.getStatics().banIpData.add(IP))
                this.sendMessage("La IP " + IP + " ha sido baneada.")
            return
        } else if (command.equals("BANIP", ignoreCase = true))
        {
            var P: Player? = null
            try {
                P = World.world.getPlayerByName(infos[1])
            } catch (e: Exception) {
                // ok
            }

            if (P == null) {
                this.sendMessage("El personaje no ha sido encontrado.")
                return
            }
            var IP = P.getAccount().lastIP
            if (IP.equals("", ignoreCase = true)) {
                this.sendMessage("La IP es inválida.")
                return
            }
            Database.getStatics().banIpData.delete(IP)
            Database.getStatics().banIpData.add(IP)
            for (entry in World.world.getAccountsByIp(IP).entries) {
                var a = entry.value
                if (a == null)
                    continue
                if (!a.lastIP.equals(IP, ignoreCase = true))
                    continue
                a.banned = true
                Database.getStatics().accountData.update(a)
                this.sendMessage("La cuenta " + a.name!! + " ha sido baneada.")
                if (a.isOnline()) {
                    var gc = a.gameClient
                    if (gc == null)
                        continue
                    this.sendMessage("El jugador " + gc.player!!.getName() + " ha sido expulsado.")
                    gc.kick()
                }
            }
            ExchangeClient.INSTANCE!!.send("SB" + IP)
            if (Database.getStatics().banIpData.add(IP))
                this.sendMessage("La IP " + IP + " ha sido baneada.")
            return
        } else if (command.equals("SHOWITEM", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            perso = World.world.getPlayerByName(name ?: "")
            if (perso == null) {
                var mess = "El personaje no ha sido encontrado."
                this.sendMessage(mess)
                return
            }
            var mess = "==========\n" + "Lista de items en el personaje :\n"
            this.sendMessage(mess)
            for (entry in perso.getItems().entries) {
                mess = "" + entry.value.getGuid() + " || " + entry.value.getTemplate().getName() + " || " + entry.value.getQuantity()
                this.sendMessage(mess)
            }

            this.sendMessage("El personaje posee : " + perso.getKamas() + " kamas.\n")
            mess = "=========== "
            this.sendMessage(mess)
            return
        } else if (command.equals("SHOWBANK", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            perso = World.world.getPlayerByName(name ?: "")
            if (perso == null) {
                var mess = "El personaje no ha sido encontrado."
                this.sendMessage(mess)
                return
            }
            var cBank = perso.getAccount()
            var mess = "==========\n" + "Lista de items en el banco :"
            this.sendMessage(mess)
            for (entry in cBank.bank) {
                mess = "" + entry.getGuid() + " || " + entry.getTemplate().getName() + " || " + entry.getQuantity()
                this.sendMessage(mess)
            }
            this.sendMessage("El personaje posee : " + cBank.bankKamas + " kamas en el banco.")
            mess = "=========== "
            this.sendMessage(mess)
            return
        }else if (command.equals("SHOWITEM", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            perso = World.world.getPlayerByName(name ?: "")
            if (perso == null) {
                var mess = "El personaje no ha sido encontrado."
                this.sendMessage(mess)
                return
            }
            var mess = "==========\n" + "Lista de items en el personaje :\n"
            this.sendMessage(mess)
            for (entry in perso.getItems().entries) {
                mess = "" + entry.value.getGuid() + " || " + entry.value.getTemplate().getName() + " || " + entry.value.getQuantity()
                this.sendMessage(mess)
            }

            this.sendMessage("El personaje posee : " + perso.getKamas() + " kamas.\n")
            mess = "=========== "
            this.sendMessage(mess)
            return
        }
        else if (command.equals("SHOWEQUIPEDITEMS", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            perso = World.world.getPlayerByName(name ?: "")
            if (perso == null) {
                var mess = "El personaje no ha sido encontrado."
                this.sendMessage(mess)
                return
            }
            var mess = "==========\n" + "Lista de items en el personaje :\n"
            this.sendMessage(mess)
            for (entry in perso.getEquippedObjects()) {
                mess = "" + entry.getGuid() + " || " + entry.getTemplate().getName() + " || " + entry.getQuantity() + " || " + entry.getPosition()
                this.sendMessage(mess)
            }

            this.sendMessage("El personaje posee : " + perso.getKamas() + " kamas.\n")
            mess = "=========== "
            this.sendMessage(mess)
            return
        }
        else if (command.equals("SHOWSTOREITEMS", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            perso = World.world.getPlayerByName(name ?: "")
            if (perso == null) {
                var mess = "El personaje no ha sido encontrado."
                this.sendMessage(mess)
                return
            }
            var mess = "==========\n" + "Lista de items en la Store :"
            this.sendMessage(mess)
            for (obj in perso.getStoreItems().entries) {
                var entry = World.world.getGameObject(obj.key)
                mess = "" + entry!!.getGuid() + " || " + entry!!.getTemplate().getName() + " || " + entry!!.getQuantity()
                this.sendMessage(mess)
            }

            mess = "=========== "
            this.sendMessage(mess)
            return
        } else if (command.equals("SHOWMOUNTITEMS", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            perso = World.world.getPlayerByName(name ?: "")
            if (perso == null) {
                var mess = "El personaje no ha sido encontrado."
                this.sendMessage(mess)
                return
            }
            var mess = "==========\n" + "Lista de items en la montura :"
            this.sendMessage(mess)
            if(perso.getMount() != null) {
                for (entry in perso.getMount()!!.getObjects().entries) {
                    mess = "" + entry.value.getGuid() + " || " + entry.value.getTemplate().getName() + " || " + entry.value.getQuantity()
                    this.sendMessage(mess)
                }
            }
            mess = "=========== "
            this.sendMessage(mess)
            return
        } else if (command.equals("BLOCKTRADE", ignoreCase = true))
        {
            var i = -1
            try {
                i = ((infos[1]).toShort()).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (i == 0) {
                Main.INSTANCE.tradeAsBlocked = false
                this.sendMessage("Los intercambios han sido desbloqueados.")
            } else if (i == 1) {
                Main.INSTANCE.tradeAsBlocked = true
                this.sendMessage("Todos los intercambios están bloqueados.")
            } else {
                this.sendMessage("Sin información.")
            }
            return
        } else if (command.equals("ERASEALLMAP", ignoreCase = true))
        {
            for (map in World.world.getMaps())
                map.delAllDropItem()
            this.sendMessage("Todos los objetos de todos los mapas han sido eliminados.")
            return
        }
        else if (command.equals("SETSPELLTYPE", ignoreCase = true))
        {
            var spellid = -1
            var typetoSet = -1
            if (infos.size >= 2)//Si se especifica un nombre de personaje
            {
                try {
                    spellid = ((infos[1]).toShort()).toInt()
                } catch (e: Exception) {
                    var str = "Sin spellID indicado."
                    this.sendMessage(str)
                    return
                }

                try {
                   typetoSet = ((infos[2]).toShort()).toInt()
                }
                catch (e: Exception) {
                    var str = "Sin tipo válido indicado."
                    this.sendMessage(str)
                    return
                }


                this.sendMessage("El hechizo ID :"+spellid+" cambiado al tipo :" + typetoSet)
            }
            else{
                var str = "Sin spellID o tipo indicado."
                this.sendMessage(str)
                return
            }
            var target = World.world.getSort(spellid)
            target!!.type = typetoSet
            for (sg in target!!.sortsStats.values) {
               sg.setTypeSwitchSpellEffects()
            }
            Database.getDynamics().spellData.updateType(target)
            return
        }
        else if (command.equals("ERASEMAP", ignoreCase = true))
        {
            this.getPlayer().getCurMap().delAllDropItem()
            this.sendMessage("Los objetos del mapa han sido eliminados.")
            return
        } else if (command.equals("MORPH", ignoreCase = true))
        {
            var morphID = -9
            try {
                morphID = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (morphID == -9) {
                var str = "MorphID inválido."
                this.sendMessage(str)
                return
            }
            var target: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                target = World.world.getPlayerByName(infos[2])
                if (target == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            if (morphID == -1) {
                morphID = ModernClassRegistry.getPlayerGfxId(target!!.getClasse(), target!!.getSexe())
                target!!.setGfxId(morphID)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(target!!.getCurMap(), target!!.getId().toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(target!!.getCurMap(), target)
                var str = "El jugador " + target!!.getName() + " tiene su apariencia original."
                this.sendMessage(str)
                return
            } else {
                target!!.setGfxId(morphID)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(target!!.getCurMap(), target!!.getId().toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(target!!.getCurMap(), target)
                var str = "El jugador " + target!!.getName() + " ha sido transformado."
                this.sendMessage(str)
                return
            }
        } else if (command.equals("DEMORPHALL", ignoreCase = true))
        {
            for (player in World.world.getOnlinePlayers()) {
                player.setGfxId(ModernClassRegistry.getPlayerGfxId(player.getClasse(), player.getSexe()))
            }
            this.sendMessage("Todos los jugadores conectados tienen su apariencia original.")
            return
        } else if (command.equals("ADDHONOR", ignoreCase = true))
        {
            var honor = 0
            try {
                honor = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            var str = "Has añadido " + honor + " puntos de honor a " + perso!!.getName() + "."
            if ((perso!!.get_align()).toInt() != Constant.ALIGNEMENT_MERCENAIRE) {
                str = "El jugador no es mercenario ... la acción ha sido anulada."
                this.sendMessage(str)
                return
            }
            perso!!.addHonor(honor)
            this.sendMessage(str)
            return
        } else if (command.equals("HONOR", ignoreCase = true))
        {
            var honor = 0
            try {
                honor = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado"
                    this.sendMessage(str)
                    return
                }
            }
            var str = "Has añadido " + honor + " puntos de honor a " + perso!!.getName() + "."
            if ((perso!!.get_align()).toInt() == Constant.ALIGNEMENT_NEUTRE) {
                str = "El jugador es neutral ... la acción ha sido anulada."
                this.sendMessage(str)
                return
            }
            perso!!.addHonor(honor)
            this.sendMessage(str)
            return
        } else if (command.equals("NOAGRO", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var name: String? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            perso = World.world.getPlayerByName(name ?: "")
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }
            perso.setCanAggro(!perso.canAggro())
            var mess = perso.getName()
            if (perso.canAggro())
                mess += " ahora puede ser agredido."
            else
                mess += " ya no puede ser agredido."
            this.sendMessage(mess)
            if (!perso.isOnline()) {
                mess = "El personaje " + perso.getName() + " no estaba conectado."
                this.sendMessage(mess)
            }
            return
        } else if (command.equals("WHOIS", ignoreCase = true))
        {
            var name = ""
            var perso: Player? = null
            try {
                name = infos[1]
            } catch (e: Exception) {
                // ok
            }

            if (name === "")
                return

            perso = World.world.getPlayerByName(name)
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            } else if (perso.getAccount().lastIP.equals("", ignoreCase = true)) {
                var mess = "Ninguna IP."
                this.sendMessage(mess)
                return
            }
            var accounts = World.world.getAccountsByIp(perso.getAccount().lastIP)
            var mess = "Whois sobre el jugador : " + name + "\n"
            mess += "Última IP : " + perso.getAccount().lastIP + "\n"
            var i = 1
            for (entry in accounts.entries) {
                var persos = ""
                var a = entry.value
                if (a == null)
                    continue
                for (entry2 in a.players.entries) {
                    perso = entry2.value
                    if (perso != null) {
                        if (persos.equals("", ignoreCase = true))
                            persos += perso.getName() + (perso.getGroupe()?.let { ":" + it.name } ?: "")
                        else
                            persos += ", " + perso.getName() + (perso.getGroupe()?.let { ":" + it.name } ?: "")
                    }
                }
                if (!persos.equals("", ignoreCase = true)) {
                    mess += "[" + i + "] " + a.name!! + " - " + persos + (if ((a.banned)) " : baneada" else "") + "\n"
                    i++
                }
            }
            this.sendMessage(mess)
            return
        } else if (command.equals("CLEANFIGHT", ignoreCase = true))
        {
            this.getPlayer().getCurMap().getFights().clear()
            this.sendMessage("Todos los combates del mapa han sido eliminados.")
            return
        } else if (command.equals("ETATSERVER", ignoreCase = true))
        {
            var etat = 1
            try {
                etat = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }
            GameServer.INSTANCE.setState(etat)
            this.sendMessage("Has cambiado el estado del servidor a " + etat + ".")
            return
        } else if (command.equals("MPTOTP", ignoreCase = true))
        {
            this.getPlayer().mpToTp = !this.getPlayer().mpToTp
            var mess = ""
            if (this.getPlayer().mpToTp)
                mess = "Acabas de activar el MP to TP."
            else
                mess = "Acabas de desactivar el MP to TP."
            this.sendMessage(mess)
            return
        } else if (command.equals("RETURNTP", ignoreCase = true))
        {
            for (perso in World.world.getOnlinePlayers()) {
                if (perso.thatMap == -1 || perso.getFight() != null)
                    continue
                perso.teleport((perso.thatMap).toShort(), perso.thatCell)
                perso.thatMap = -1
                perso.thatCell = -1
            }
            this.sendMessage("Acabas de devolver a todos los jugadores a su antigua posición.")
            return
        } else if (command.equals("GETCASES", ignoreCase = true))
        {
            if (this.getPlayer().getCases) {
                this.sendMessage("El getCases acaba de desactivarse :")
                var i = ""
                for (c in this.getPlayer().thisCases)
                    i += ";" + c
                this.sendMessage(i.substring(1))
                this.getPlayer().thisCases.clear()
            } else
                this.sendMessage("El getCases acaba de activarse. Muévete por el mapa para capturar las celdas.")
            this.getPlayer().getCases = !this.getPlayer().getCases
            return
        } else if (command.equals("WALKFAST", ignoreCase = true))
        {
            if (this.getPlayer().walkFast)
                this.sendMessage("La marcha instantánea ha sido desactivada.")
            else
                this.sendMessage("La marcha instantánea ha sido activada.")
            this.getPlayer().walkFast = !this.getPlayer().walkFast
            return
        } else if (command.equals("LISTMAP", ignoreCase = true))
        {
            var data = ""
            var i = World.world.getMapByPosInArray(this.getPlayer().getCurMap().getX(), this.getPlayer().getCurMap().getY())
            for (map in i)
                data += map.getId().toString() + " | "
            this.sendMessage(data)
            return
        } else if (command.equals("DELINVENTORY", ignoreCase = true))
        {
            var perso: Player? = null
            infos = java.util.regex.Pattern.compile(" ").split(msg,  3)
            try {
                perso = World.world.getPlayerByName(infos[1])
            } catch (e: Exception) {
                // ok
            }

            if (perso == null) {
                this.sendMessage("El nombre del personaje es incorrecto.")
                return
            }
            var i = 0
            var list: ArrayList<GameObject> = ArrayList()
            list.addAll(perso.getItems().values)
            for (obj in list) {
                var guid = obj.getGuid()
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(perso, guid)
                perso.deleteItem(guid)
                i++
            }

            this.sendMessage("Acabas de eliminar " + i + " objetos al jugador " + perso.getName() + ".")
            return
        } else if (command.equals("RMOBS", ignoreCase = true))
        {
            if (Constant.isInGladiatorDonjon(this.getPlayer().getCurMap().getId().toInt())) {
                if(this.getPlayer().getCurMap().getMobGroups().size < 1) {
                    Gladiatrool.spawnGroupGladiatrool(this.getPlayer().getCurMap().getId())
                }
            }
            else if(ArrayUtils.contains(Constant.HOTOMANI_MAPID,this.getPlayer().getCurMap().getId().toInt())){
                if(this.getPlayer().getCurMap().getMobGroups().size < 3) {
                    Hotomani.spawnGroupHotomani(this.getPlayer().getCurMap().getId())
                }
            }
            else if(ArrayUtils.contains(Constant.HOTOMANIDJ_MAPID,this.getPlayer().getCurMap().getId().toInt())){
                if(this.getPlayer().getCurMap().getMobGroups().size < 1) {
                    if ((this.getPlayer().getCurMap().getId()).toInt() == 12010) // Hotomani grupos salle1
                        Hotomani.spawnGroupe1()
                    else if ((this.getPlayer().getCurMap().getId()).toInt() == 12017) // Hotomani grupos salle2
                        Hotomani.spawnGroupe2()
                    else if ((this.getPlayer().getCurMap().getId()).toInt() == 12000) // Hotomani grupos salle3
                        Hotomani.spawnGroupe3()
                    else if ((this.getPlayer().getCurMap().getId()).toInt() == 12015) // Hotomani grupos salle4
                        Hotomani.spawnGroupe4()
                    else if ((this.getPlayer().getCurMap().getId()).toInt() == 12014) // Hotomani grupos salle5
                        Hotomani.spawnGroupe5()
                    else if ((this.getPlayer().getCurMap().getId()).toInt() == 12028) { // Hotomani boss
                        Hotomani.spawnBossBoth()
                        Hotomani.spawnBoss2()
                        Hotomani.spawnBoss1()
                    }
                }
            }
            else{
                this.getPlayer().getCurMap().refreshSpawns()
            }
            var mess = "Los spawns de monstruos del mapa han sido refrescados."
            this.sendMessage(mess)
            return
        } else if (command.equals("DELJOB", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            infos = java.util.regex.Pattern.compile(" ").split(msg,  3)
            var job = -1
            try {
                job = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            try {
                perso = World.world.getPlayerByName(infos[2])
            } catch (e: Exception) {
                // ok
            }

            if (perso == null) {
                this.sendMessage("El nombre del personaje es incorrecto.")
                return
            }
            if (job < 1)
                return
            var jobStats = perso.getMetierByID(job)
            if (jobStats == null)
                return
            perso.unlearnJob(jobStats.id)
            SocketManager.GAME_SEND_STATS_PACKET(perso)
            Database.getStatics().playerData.update(perso)
            SocketManager.GAME_SEND_MESSAGE(perso, "Acabas de desaprender un oficio, por favor reconéctate.")
            this.sendMessage("Has eliminado el oficio " + job + " en el personaje " + perso.getName() + ".")
            return
        } else if (command.equals("ADDTRIGGER", ignoreCase = true))
        {
            var args = ""
            try {
                args = infos[1]
            } catch (e: Exception) {
                // ok
            }

            if (args.equals("")) {
                var str = "Valor inválido."
                this.sendMessage(str)
                return
            }

            this.getPlayer().getCurCell()!!.addOnCellStopAction(0, args, "-1", uncheckedCast<GameMap>(null))
            var success = Database.getDynamics().scriptedCellData.update(this.getPlayer().getCurMap().getId().toInt(), this.getPlayer().getCurCell()!!.getId(), 0, 1, args, "-1")
            var str = ""
            if (success)
                str = "El trigger ha sido añadido."
            else
                str = "El trigger no ha sido añadido."
            this.sendMessage(str)
            return
        } else if (command.equals("DELTRIGGER", ignoreCase = true))
        {
            var cellID = -1
            try {
                cellID = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (cellID == -1
                    || this.getPlayer().getCurMap().getCase(cellID) == null) {
                var str = "CellID inválido."
                this.sendMessage(str)
                return
            }
            this.getPlayer().getCurMap().getCase(cellID)!!.clearOnCellAction()
            var success = Database.getDynamics().scriptedCellData.delete(this.getPlayer().getCurMap().getId().toInt(), cellID)
            var str = ""
            if (success)
                str = "El trigger ha sido retirado."
            else
                str = "El trigger no ha sido retirado."
            this.sendMessage(str)
            return
        } else if (command.equals("SAVETHAT", ignoreCase = true))
        {
            this.getPlayer().thatMap = (this.getPlayer().getCurMap().getId()).toInt()
            this.getPlayer().thatCell = this.getPlayer().getCurCell()!!.getId()
            this.sendMessage("Has guardado el mapa " + this.getPlayer().thatMap + " y la casilla " + this.getPlayer().thatCell + ".")
            return
        } else if (command.equals("APPLYTHAT", ignoreCase = true))
        {
            if (this.getPlayer().thatMap == -1 || this.getPlayer().thatCell == -1) {
                this.sendMessage("Imposible añadir el trigger, usa el comando SAVETHAT antes.")
                return
            }
            this.getPlayer().getCurCell()!!.addOnCellStopAction(0, this.getPlayer().thatMap.toString() + "," + this.getPlayer().thatCell, "-1", null)
            Database.getDynamics().scriptedCellData.update(this.getPlayer().getCurMap().getId().toInt(), this.getPlayer().getCurCell()!!.getId(), 0, 1, this.getPlayer().thatMap.toString() + "," + this.getPlayer().thatCell, "-1")
            this.sendMessage("REPLACE INTO `scripted_cells` VALUES ('" + this.getPlayer().getCurMap().getId() + "', '" + this.getPlayer().getCurCell()!!.getId() + "','0','1','" + this.getPlayer().thatMap + "," + this.getPlayer().thatCell + "','-1');" +
                    "\nHas aplicado el trigger.")
            this.getPlayer().thatMap = -1
            this.getPlayer().thatCell = -1
            return
        } else if (command.equals("STRIGGER", ignoreCase = true))
        {
            this.getPlayer().thatMap = (this.getPlayer().getCurMap().getId()).toInt()
            this.getPlayer().thatCell = this.getPlayer().getCurCell()!!.getId()
            this.sendMessage("Has guardado el mapa " + this.getPlayer().thatMap + " y la casilla " + this.getPlayer().thatCell + ".")
            return
        } else if (command.equals("APTRIGGER", ignoreCase = true))
        {
            if (this.getPlayer().thatMap == -1
                    || this.getPlayer().thatCell == -1) {
                this.sendMessage("Imposible añadir el trigger, usa el comando STRIGGER antes.")
                return
            }
            World.world.getMap(this.getPlayer().thatMap.toShort())!!.getCase(this.getPlayer().thatCell)!!.addOnCellStopAction(0, this.getPlayer().getCurMap().getId().toString() + "," + this.getPlayer().getCurCell()!!.getId(), "-1", null)
            Database.getDynamics().scriptedCellData.update(this.getPlayer().thatMap, this.getPlayer().thatCell, 0, 1, this.getPlayer().getCurMap().getId().toString() + "," + this.getPlayer().getCurCell()!!.getId(), "-1")
            this.getPlayer().thatMap = -1
            this.getPlayer().thatCell = -1
            this.sendMessage("Has aplicado el trigger.")
            return
        } else if (command.equals("INFOS", ignoreCase = true))
        {
            var uptime = System.currentTimeMillis() - Config.INSTANCE.startTime
            var day = ((uptime).toInt() / (1000 * 3600 * 24))
            uptime %= (1000 * 3600 * 24)
            var hour = ((uptime).toInt() / (1000 * 3600))
            uptime %= (1000 * 3600)
            var min = ((uptime).toInt() / (1000 * 60))
            uptime %= (1000 * 60)
            var sec = ((uptime).toInt() / (1000))
            var message = "\n**Global informations system of the Demonis emulator :**\n\nUptime : " + day + "j " + hour + "h " + min + "m " + sec + "s.\n"
            message += "Online players         : " + GameServer.getClients().size + "\n"
            message += "Unique online players  : " + GameServer.getPlayersNumberByIp() + "\n"
            message += "Online clients         : " + GameServer.getClients().size + "\n"
            var mb = 1024 * 1024
            var instance = Runtime.getRuntime()
            message += "\n<u>Heap utilization statistics :</u>"
            message += "\nTotal Memory : " + instance.totalMemory() / mb + " Mo."
            message += "\nFree Memory  : " + instance.freeMemory() / mb + " Mo."
            message += "\nUsed Memory  : " + (instance.totalMemory() - instance.freeMemory()) / mb + " Mo."
            message += "\nMax Memory   : " + instance.maxMemory() / mb + " Mo."
            message += "\n\n<u>Available processor :</u> " + instance.availableProcessors()
            var list = Thread.getAllStackTraces().keys
            var news = 0
            var running = 0
            var blocked = 0
            var waiting = 0
            var sleeping = 0
            var terminated = 0
            for (thread in list) {
                when (thread.getState()) {
                    Thread.State.NEW -> news++
                    Thread.State.RUNNABLE -> running++
                    Thread.State.BLOCKED -> blocked++
                    Thread.State.WAITING -> waiting++
                    Thread.State.TIMED_WAITING -> sleeping++
                    Thread.State.TERMINATED -> news++
                }
            }

            message +="\n\n<u>Informations of " + list.size + " threads :</u> "
            message += "\nNEW           : " + news
            message += "\nRUNNABLE      : " + running
            message += "\nBLOCKED       : " + blocked
            message += "\nWAITING       : " + waiting
            message += "\nTIMED_WAITING : " + sleeping
            message += "\nTERMINATED    : " + terminated
            this.sendMessage(message + "\n")
            if(infos.size > 1) {
                message = "List of all threads :\n"
                for (thread in list)
                    message += "- " + thread.id + "-> "+ thread.priority + " -> " + thread.name + " -> " + thread.getState().name.uppercase() + "" + (if (thread.isDaemon()) " (Daemon)" else "") + " ressources " + thread.getContextClassLoader() + ".\n"
                this.sendMessage(message)
            }
            return
        } else if (command.equals("STARTFIGHT", ignoreCase = true))
        {
            if (this.getPlayer().getFight() == null) {
                this.sendMessage("Debes estar en un combate.")
                return
            }
            this.getPlayer().getFight().startFight()
            this.sendMessage("El combate ha comenzado.")
            return
        } else if (command.equals("ENDFIGHT", ignoreCase = true))
        {
            if (this.getPlayer().getFight() == null) {
                this.sendMessage("El combate no existe.")
                return
            }
            var i = -1
            try {
                i = ((infos[1]).toShort()).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (i == 0) {
                this.getPlayer().getFight().endFight(false)
                this.sendMessage("¡El equipo de los jugadores muere!")
            } else if (i == 1) {
                this.getPlayer().getFight().endFight(true)
                this.sendMessage("¡El equipo de los monstruos muere!")
            } else {
                this.sendMessage("Sin información.")
            }
            return
        } else if (command.equals("ENDFIGHTALL", ignoreCase = true))
        {
            try {
                for (client in GameServer.getClients()) {
                    var player = client.getPlayer()
                    if (player == null)
                        continue
                    var f = player.getFight()
                    if (f == null)
                        continue
                    try {
                        if (f.getLaunchTime() > 1)
                            continue
                        f.endFight(true)
                        this.sendMessage("El combate de " + player.getName() + " ha terminado.")
                    } catch (e: Exception) {
                        // ok
                        this.sendMessage("El combate de " + player.getName() + " ya había terminado.")
                    }
                }
            } catch (e: Exception) {
                log.error("Error en command", e)
                this.sendMessage("Error en el comando endfightall : " + e.message + ".")
            } finally {
                this.sendMessage("Todos los combates han terminado.")
            }
            return
        } else if (command.equals("MAPINFO", ignoreCase = true))
        {
            var mess = "==========\n" + "Lista de PNJs del Mapa :"
            this.sendMessage(mess)
            var map = this.getPlayer().getCurMap()
            for (entry in map.getNpcs().entries) {
                mess = entry.key.toString() + " | " + entry.value.template.id + " | " + entry.value.cellId + " | " + (entry.value.template.getInitQuestionId(this.getPlayer().getCurMap().getId().toInt())).toInt()
                this.sendMessage(mess)
            }
            mess = "Lista de grupos de monstruos :"
            this.sendMessage(mess)
            for (entry in map.getMobGroups().entries) {
                mess = entry.key.toString() + " | " + entry.value.getCellId() + " | " + entry.value.getAlignement() + " | " + entry.value.getMobs().size
                this.sendMessage(mess)
            }
            mess = "=========== "
            this.sendMessage(mess)
            return
        } else if (command.equals("UNBANIP", ignoreCase = true))
        {
            var perso: Player? = null
            try {
                perso = World.world.getPlayerByName(infos[1])
            } catch (e: Exception) {
                // ok
            }
            if (perso == null) {
                this.sendMessage("El nombre del personaje no es correcto.")
                return
            }
            if (Database.getStatics().banIpData.delete(perso.getAccount().currentIp)) {
                var ip = perso.getAccount().currentIp
                for (a in World.world.getAccounts()) {
                    if(a.lastIP.equals(ip)){
                        a.banned = false
                        Database.getStatics().accountData.update(a)
                        this.sendMessage("La cuenta '"+a.name+"' ha sido desbaneado.")
                    }
                }

                perso.getAccount().banned = false
                this.sendMessage("La IP '"+ip+"' ha sido desbaneada.")
                return
            }
            return
        }
        else if (command.equals("UNBANIPBYIP", ignoreCase = true))
        {
            var ip: String? = null
            try {
                ip = infos[1]
            } catch (e: Exception) {
                // ok
            }

            if (Database.getStatics().banIpData.delete(uncheckedCast(ip))){
                for (a in World.world.getAccounts()) {
                    if(a.lastIP.equals(ip)){
                        a.banned = false
                        this.sendMessage("La cuenta '"+a.name+"' ha sido desbaneado.")
                    }
                }

                this.sendMessage("La IP '"+ip+"' ha sido desbaneada.")
                return
            }
            return
        }
        else if (command.equals("UNBAN", ignoreCase = true))
        {
            var P = World.world.getPlayerByName(infos[1])
            if (P == null) {
                this.sendMessage("Personaje no encontrado.")
                return
            }
            if (P.getAccount() == null)
                Database.getStatics().accountData.load(P.getAccID())
            if (P.getAccount() == null) {
                this.sendMessage("El personaje no tiene cuenta.")
                return
            }
            P.getAccount().banned = false
            Database.getStatics().accountData.update(P.getAccount())
            this.sendMessage("Has desbaneado " + P.getName() + ".")
            return
        } else if (command.equals("EXIT", ignoreCase = true))
        {
            this.sendMessage("Lanzamiento del reinicio.")
            Main.INSTANCE.getRunnables().add { Main.INSTANCE.stop("Exit by administrator") }
            return
        } else if (command.equals("SETMAX", ignoreCase = true))
        {
            var i = (infos[1]).toShort()
            this.sendMessage("El máximo de jugadores ha sido fijado a : " + i)
            GameServer.MAX_PLAYERS = i
            return
        }
        else if (command.equals("SETSERVERONLYGM", ignoreCase = true))
        {
            try {
                var bool = (infos[1]).toInt() == 1
                if(bool){
                    if(GameServer.INSTANCE.getState() != 0) {
                        GameServer.INSTANCE.closeServerForPlayers()
                        this.sendMessage("El servidor ha sido cerrado a los jugadores")
                    }
                    else {
                        this.sendMessage("El servidor ya está cerrado a los jugadores")
                    }
                }

                if(!bool){
                    GameServer.INSTANCE.openServerForPlayers()
                    this.sendMessage("El servidor ha sido abierto a los jugadores")
                }

            }
            catch (e: Exception) {
                this.sendMessage("Solo 0 o 1 autorizado : 1 para cerrado 0 para abierto")
            }
            return
        }
        else if (command.equals("SETIA", ignoreCase = true)) {
            try {
                var IA = (infos[1]).toInt()
                var MobID = (infos[2]).toInt()
                var mob = World.world.getMonstre(MobID)
                if(mob == null) {
                    this.sendMessage("Ningún monstruo con ID '" + MobID + "' encontrado")
                    return
                }

                if(IA > 100 || IA <=0){
                    this.sendMessage("IA '" + IA + "' inválido")
                    return
                }

                var oldIA = mob.getIa()
                mob.setIA(IA)
                Database.getDynamics().monsterData.updateMonsterIA(mob.getId(),IA)
                this.sendMessage("La IA del monstruo '"+ mob.getName()+"' ha cambiado de '"+ oldIA+ "' a '" +IA+"'")
            }
            catch (e: Exception) {
                this.sendMessage("IA o MobID no válido " + e.message)
            }
            return
        }
        else if (command.equals("SAVE", ignoreCase = true) && !Config.INSTANCE.isSaving)
        {
            WorldSave.cast(1)
            var mess = "¡Guardado lanzado!"
            this.sendMessage(mess)
            return
        } else if (command.equals("LEVEL", ignoreCase = true))
        {
            var count = 0
            try {
                count = (infos[1]).toInt()
                if (count < 1)
                    count = 1
                if (count > World.world.getExpLevelSize())
                    count = World.world.getExpLevelSize()
                var perso: Player? = this.getPlayer()
                if (infos.size == 3)//Si el nombre del personaje es specifie
                {
                    var name = infos[2]
                    perso = World.world.getPlayerByName(name)
                    if (perso == null)
                        perso = this.getPlayer()
                }
                if (perso!!.getLevel() < count) {

                    while (perso!!.getLevel() < count)
                        perso!!.levelUp(false, true)
                    SocketManager.GAME_SEND_NEW_LVL_PACKET(perso!!.getGameClient(), perso!!.getLevel())
                    SocketManager.GAME_SEND_STATS_PACKET(perso!!)
                    SocketManager.GAME_SEND_SPELL_LIST(perso!!)
                }
                var mess = "Has fijado el nivel de " + perso!!.getName() + " a " + count + "."
                this.sendMessage(mess)
            } catch (e: Exception) {
                // ok
                this.sendMessage("Valor incorrecto.")
                return
            }
            return
        } else if (command.equals("KAMAS", ignoreCase = true))
        {
            var count = 0L
            try {
                count = infos[1].toLong()
            } catch (e: Exception) {
                // ok
                this.sendMessage("Valor incorrecto.")
                return
            }
            if (count == 0L) {
                this.sendMessage("Valor inútil.")
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size == 3)//Si el nombre del personaje es specifie
            {
                var name = infos[2]
                perso = World.world.getPlayerByName(name)
                if (perso == null)
                    perso = this.getPlayer()
            }
            var curKamas = perso!!.getKamas()
            var newKamas = 0L
            if (Formulas.willLongAdditionOverflow(curKamas, count)) {
                newKamas = Long.MAX_VALUE
            }
            else{
                newKamas = curKamas + count
            }

            if (newKamas < 0)
                newKamas = 0
            perso!!.setKamas(newKamas)
            if (perso!!.isOnline())
                SocketManager.GAME_SEND_STATS_PACKET(perso!!)
            var mess = "Has "
            mess += (if (count < 0) "quitado" else "añadido") + " "
            mess += Math.abs(count).toString() + " kamas a " + perso!!.getName() + "."
            this.sendMessage(mess)
            return
        } else if (command.equals("ITEMSET", ignoreCase = true))
        {
            var tID = 0
            try {
                tID = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            var IS = World.world.getItemSet(tID)
            if (tID == 0 || IS == null) {
                var mess = "El set " + tID + " no existe."
                this.sendMessage(mess)
                return
            }
            var useMax = false
            var rarity = 0
            if (infos.size == 3)
                useMax = infos[2].equals("MAX") //Si un tirada es specifie
                rarity = (infos[3]).toInt()
            for (t in IS.getItemTemplates()) {
                var obj = t.createNewItem(1, useMax,rarity)
                if(this.getPlayer().addObjet(obj!!, true))
                    World.world.addGameObject(obj, true)
            }
            var str = "Creación del set " + tID + " conseguida"
            if (useMax)
                str += " con stats máximas"
            str += "."
            this.sendMessage(str)
            return
        } else if (command.equals("ITEM", ignoreCase = true) || command.equals("!getitem", ignoreCase = true))
        {
            if(infos.size==4&&infos[2].equals("RARITYTEST", ignoreCase = true)){
                var player =this.getPlayer()
                if (!java.lang.Boolean.getBoolean("demonis.rarity.debug")||player.getGroupe()?.haveCommand("ITEM")!=true||player.getFight()!=null){
                    this.sendMessage("Creación de rareza de test desactivada.");return
                }
                try{
                    var template =World.world.getObjTemplate((infos[1]).toInt())
                    var debug = uncheckedCast<GameObject>(feature.rarity.ItemRarity.createDebug(template!!,(infos[3]).toInt(),5))
                    World.world.addGameObject(debug,true);player.addObjet(debug)
                    this.sendMessage("Ejemplar de receta creado, tier "+feature.rarity.ItemRarity.name(debug.getRarity())+".")
                }catch (invalid: RuntimeException){this.sendMessage("Parámetros de rareza de test inválidos.");}
                return
            }
            var tID = 0
            try {
                tID = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (tID == 0) {
                var mess = "La plantilla " + tID + " no existe."
                this.sendMessage(mess)
                return
            }
            var qua = 1
            if (infos.size >= 3)//Si una cantidad es specifiee
            {
                try {
                    qua = (infos[2]).toInt()
                } catch (e: Exception) {
                    // ok
                }
            }
            var useMax = false
            var rarity = 0
            var pseudo = ""
            // Parsing flexible : `objeto <tID> <qua> [apodo] [máx] [rarity]`
            // pero [apodo] es opcional — si el arg #3 es "máx" o un número (rarité),
            // se el procesa directement como tal al lugar de buscar un jugador inexistant.
            var idx = 3
            if (infos.size > idx && !infos[idx].equals("MAX", ignoreCase = true)) {
                try {
                    rarity = (infos[idx]).toInt()
                    idx++
                } catch (nfe: NumberFormatException) {
                    pseudo = infos[idx]
                    idx++
                }
            }
            if (infos.size > idx && infos[idx].equals("MAX", ignoreCase = true)) {
                useMax = true
                idx++
            }
            if (infos.size > idx) {
                try {
                    rarity = (infos[idx]).toInt()
                } catch (ignored: NumberFormatException) {}
            }


            var t = World.world.getObjTemplate(tID)
            if (t == null) {
                var mess = "La plantilla " + tID + " no existe."
                this.sendMessage(mess)
                return
            }
            if (t.getType() == Constant.ITEM_TYPE_OBJET_ELEVAGE
                    && (t.getStrTemplate().isEmpty() || t.getStrTemplate().equals("", ignoreCase = true))) {
                this.sendMessage("Imposible crear el item de cría. El StrTemplate (" + tID + ") está vacío.")
                return
            }
            if (qua < 1)
                qua = 1
            // Upstream 1.8.102 (CommandAdmin.java:2237-2241).
            var obj: GameObject?
            try {
                obj = if (feature.runeshield.RuneShieldSystem.isRuneShield(t))
                    feature.runeshield.RuneShieldSystem.createStaff(t, this.getPlayer(), qua, rarity)
                else t.createNewItem(qua, useMax, rarity)
            } catch (runicInvalid: IllegalArgumentException) { this.sendMessage(runicInvalid.message ?: ""); return
            } catch (runicInvalid: IllegalStateException) { this.sendMessage(runicInvalid.message ?: ""); return }
            if(t.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                //obj.setMountStats(this!!.player, null)
                var mount = Mount(Constant.getMountColorByParchoTemplate(obj!!.getTemplate().getId()), this.getPlayer().getId(), false)
                obj!!.clearStats()
                obj!!.getStats().addOneStat(995, - (mount.getId()))
                obj!!.getTxtStat().put(996, this.getPlayer().getName())
                obj.getTxtStat().put(997, mount.getName())
                mount.setToMax()
            }
            // Détermine la objetivo : apodo precisado → el otro jugador, si no sí-mismo.
            var target: Player? = if (pseudo.equals("")) this.getPlayer() else World.world.getPlayerByName(pseudo)
            if (target == null) {
                SocketManager.GAME_SEND_MESSAGE(this.getPlayer(),
                        "El jugador \"" + pseudo + "\" no ha sido encontrado. Item generado sobre ti mismo.")
                target = this.getPlayer()
            }
            if (target!!.addObjet(uncheckedCast(obj), true)) {
                World.world.addGameObject(obj!!, true)
            }
            var str = "Creación del objeto " + tID + " conseguida"
            if (useMax) str += " con stats máximas"
            if (rarity > 0) str += " de rareza " + rarity
            str += "."
            target!!.sendMessage(str)
            SocketManager.GAME_SEND_Ow_PACKET(target!!)
            return
        } else if (command.equals("SPELLPOINT", ignoreCase = true))
        {
            var pts = -1
            try {
                pts = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (pts == -1) {
                var str = "Valor inválido."
                this.sendMessage(str)
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.addSpellPoint(pts)
            SocketManager.GAME_SEND_STATS_PACKET(perso!!)
            var str = "Has añadido " + pts + " puntos de hechizos a " + perso!!.getName() + "."
            this.sendMessage(str)
            return
        } else if(command.equals("UTILITY", ignoreCase = true))
        {
            when (infos[1].uppercase()) {
                "COLLECTOR" -> {
                    when (infos[2].uppercase()) {
                        "GET" -> {
                            var collector = World.world.getCollector((infos[3]).toInt())
                            if (collector == null || collector.inFight > 0 || collector.inExchange || collector.map != this.getPlayer().getCurMap().getId())
                                return
                            collector.inExchange = true
                            SocketManager.GAME_SEND_ECK_PACKET(this.getClient()!!, 8, collector.id.toString() + "")
                            SocketManager.GAME_SEND_ITEM_LIST_PACKET_PERCEPTEUR(this.getClient()!!, collector)
                            this.getPlayer().setExchangeAction(ExchangeAction(ExchangeAction.TRADING_WITH_COLLECTOR, collector.id))
                            this.getPlayer().DialogTimer()
                        }
                        else -> {
                            var message = StringBuilder("All id of collectors present on the map " + this.getPlayer().getCurMap().getId() + " :<br>")
                            World.world.getCollectors().values.stream().filter { collector1 -> collector1.map == this.getPlayer().getCurMap().getId() }.forEach { collector1 ->
                                    message.append("> ").append(collector1.id).append(" | ").append(collector1.date).append(" | ")
                                            .append(if (World.world.getGuild(collector1.guildId) != null) World.world.getGuild(collector1.guildId).name else "Unknow").append("<br>") }
                            this.sendMessage(message.toString())
                        }
                    }
                }
                "RECEIVE" -> {
                    try {
                        this.getPlayer().getGameClient().parsePacket(infos[2])
                    } catch (e: InterruptedException) {
                        log.error("Error en command", e)
                        this.sendErrorMessage("Has fallado la estructura del comando. Inténtalo de nuevo.")
                    }
                    this.sendSuccessMessage("Envías al servidor este paquete : " + infos[2])
                }
                "DEBUG" -> {
                }
            }
        } else if (command.equals("LSPELL", ignoreCase = true))
        {
            var spell = -1
            try {
                spell = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (spell == -1) {
                var str = "Valor inválido."
                this.sendMessage(str)
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.learnSpell(spell, 1, true, true, true)
            var str = "El hechizo " + spell + " ha sido aprendido por " + perso!!.getName() + "."
            this.sendMessage(str)
            return
        } else if (command.equals("CAPITAL", ignoreCase = true))
        {
            var pts = -1
            try {
                pts = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (pts == -1) {
                var str = "Valor inválido."
                this.sendMessage(str)
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.addCapital(pts)
            SocketManager.GAME_SEND_STATS_PACKET(perso!!)
            var str = "Has añadido " + pts + " puntos de capital a " + perso!!.getName() + "."
            this.sendMessage(str)
            return
        } else if (command.equals("ALIGN", ignoreCase = true))
        {
            var align = -1
            try {
                align = ((infos[1]).toByte()).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (align < Constant.ALIGNEMENT_NEUTRE
                    || align > Constant.ALIGNEMENT_MERCENAIRE) {
                var str = "Valor inválido."
                this.sendMessage(str)
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.modifAlignement(align)
            var a = ""
            if (align == 0)
                a = "neutre"
            else if (align == 1)
                a = "bontarien"
            else if (align == 2)
                a = "brakmarien"
            else if (align == 3)
                a = "serianne"
            var str = "La alineación del jugador ha sido modificada a " + a + "."
            this.sendMessage(str)
            return
        } else if (command.equals("LIFE", ignoreCase = true))
        {
            var count = 0
            try {
                count = (infos[1]).toInt()
                if (count < 0)
                    count = 0
                if (count > 100)
                    count = 100
                var perso: Player? = this.getPlayer()
                if (infos.size == 3)//Si el nombre del personaje es specifie
                {
                    var name = infos[2]
                    perso = World.world.getPlayerByName(name)
                    if (perso == null)
                        perso = this.getPlayer()
                }
                var newPDV = perso!!.getMaxPdv() * count / 100
                perso!!.setPdv(newPDV)
                if (perso!!.isOnline())
                    SocketManager.GAME_SEND_STATS_PACKET(perso!!)
                var mess = "Has fijado el porcentaje de vitalidad de " + perso!!.getName() + " a " + count + "%."
                this.sendMessage(mess)
            } catch (e: Exception) {
                // ok
                this.sendMessage("Valor incorrecto.")
                return
            }
            return
        } else if (command.equals("XPJOB", ignoreCase = true))
        {
            var job = -1
            var xp = -1
            try {
                job = (infos[1]).toInt()
                xp = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (job == -1 || xp < 0) {
                var str = "Valores inválidos."
                this.sendMessage(str)
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size > 3)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[3])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado"
                    this.sendMessage(str)
                    return
                }
            }
            var SM = perso!!.getMetierByID(job)
            if (SM == null) {
                var str = "El jugador no posee el oficio pedido."
                this.sendMessage(str)
                return
            }
            SM.addXp(perso!!, xp.toLong())
            var SMs: ArrayList<JobStat> = ArrayList()
            SMs.add(SM)
            SocketManager.GAME_SEND_JX_PACKET(perso!!, SMs)
            var str = "Has añadido " + xp + " puntos de experiencia al oficio " + job + " de " + perso!!.getName() + "."
            this.sendMessage(str)
            return
        } else if (command.equals("LJOB", ignoreCase = true))
        {
            var job = -1
            try {
                job = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (job == -1 || World.world.getMetier(job) == null) {
                var str = "Valor inválido."
                this.sendMessage(str)
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.learnJob(World.world.getMetier(job)!!)
            var str = "El oficio " + job + " ha sido aprendido por " + perso!!.getName() + "."
            this.sendMessage(str)
            return
        } else if (command.equals("UNLSPELL", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 2)//Si se especifica un nombre de personaje
            {
                perso = World.world.getPlayerByName(infos[2])
                if (perso == null) {
                    var str = "El personaje no ha sido encontrado."
                    this.sendMessage(str)
                    return
                }
            }
            perso!!.setExchangeAction(ExchangeAction(ExchangeAction.FORGETTING_SPELL, 0))
            SocketManager.GAME_SEND_FORGETSPELL_INTERFACE('+', perso!!)
            return
        } else if (command.equals("SPAWN", ignoreCase = true))
        {
            var Mob: String? = null
            try {
                Mob = infos[1]
            } catch (e: Exception) {
                // ok
            }

            if (Mob == null) {
                this.sendMessage("Los parámetros son inválidos.")
                return
            }
            var spawned = this.getPlayer().getCurMap().spawnGroupOnCommand(this.getPlayer().getCurCell()!!.getId(), Mob, true)
            if (!spawned) {
                this.sendMessage("Imposible generar este grupo : monstruo o grado inválido.")
                return
            }
            this.sendMessage("Has añadido un grupo de monstruos.")
            return
        } else if (command.equals("SHUTDOWN", ignoreCase = true))
        {
            var time = 30
            var OffOn = 0
            try {
                OffOn = (infos[1]).toInt()
                time = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }

            //World.sendWebhookInformations(Config.INSTANCE.DISCORD_CHANNEL_INFO," Se ha programado un reinicio en "+time+ " minutos.",this.getPlayer() )
            if (OffOn == 1 && this.isTimerStart())// pide de demarer el reboot
            {
                this.sendMessage("Ya hay un reinicio programado.")
            } else if (OffOn == 1 && !this.isTimerStart()) {
                if (time <= 5) {
                    for (player in World.world.getOnlinePlayers()) {
                        player.sendServerMessage(Lang.get(player, 14))
                        player.send("M13")
                    }
                    Main.INSTANCE.fightAsBlocked = true
                }
                this.setTimer(createTimer(time))
                this.getTimer()!!.start()
                this.setTimerStart(true)
                var timeMSG = "minutes"
                if (time <= 1)
                    timeMSG = "minute"
                SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;" + time + " " + timeMSG)
                this.sendMessage("Reinicio programado.")
            } else if (OffOn == 0 && this.isTimerStart()) {
                this.getTimer()!!.stop()
                this.setTimerStart(false)
                for (player in World.world.getOnlinePlayers())
                    player.sendServerMessage(Lang.get(player, 15))
                Main.INSTANCE.fightAsBlocked = false
                this.sendMessage("Reinicio detenido.")
            } else if (OffOn == 0 && !this.isTimerStart()) {
                this.sendMessage("No hay ningún reinicio en marcha.")
            }
            return
        } else if (command.equals("LINEM", ignoreCase = true))
        {
            var line = "|"
            for (split in java.util.regex.Pattern.compile(",").split(infos[1])) {
                var id = (split).toInt()
                var monster = World.world.getMonstre(id)
                for (mobGrade in monster!!.getGrades().values)
                    line += monster!!.getId().toString() + "," + mobGrade.getLevel() + "|"
            }
            this.sendMessage(line)
            return
        } else if (command.equals("ENERGIE", ignoreCase = true))
        {
            try {
                var perso: Player? = this.getPlayer()
                var name: String? = null
                name = infos[2]
                perso = World.world.getPlayerByName(name)
                var jet = (infos[1]).toInt()
                var EnergyTotal = perso!!.getEnergy() + jet
                if (EnergyTotal > 10000)
                    EnergyTotal = 10000
                perso!!.setEnergy(EnergyTotal)
                SocketManager.GAME_SEND_STATS_PACKET(perso!!)
                this.sendMessage("Has fijado la energía de " + perso!!.getName() + " a " + EnergyTotal + ".")
                return
            } catch (e: Exception) {

            }
            return
        } else if (command.equals("RES", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            perso = World.world.getPlayerByName(infos[1])
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }
            if (perso.getFight() != null) {
                this.sendMessage("El personaje está en combate.")
                return
            }
            if (perso.isOnline()) {
                this.sendMessage("Has devuelto a la vida a " + perso.getName() + ".")
                perso.setAlive()
            } else
                this.sendMessage("El personaje no está conectado.")
            return
        } else if (command.equals("KICKALL", ignoreCase = true))
        {
            this.sendMessage("Todo el mundo va a ser expulsado.")
            GameServer.INSTANCE.kickAll(false)
            return
        } else if (command.equals("RESET", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 1) {
                perso = World.world.getPlayerByName(infos[1])
            }
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }
            perso.getStats().addOneStat(125, -perso.getStats().getEffect(125))
            perso.getStats().addOneStat(124, -perso.getStats().getEffect(124))
            perso.getStats().addOneStat(118, -perso.getStats().getEffect(118))
            perso.getStats().addOneStat(123, -perso.getStats().getEffect(123))
            perso.getStats().addOneStat(119, -perso.getStats().getEffect(119))
            perso.getStats().addOneStat(126, -perso.getStats().getEffect(126))
            perso.getStatsParcho().getEffects().clear()
            perso.addCapital((perso.getLevel() - 1) * 5 - perso.get_capital())
            SocketManager.GAME_SEND_STATS_PACKET(perso)
            this.sendMessage("Has restablecido a " + perso.getName() + ".")
            return
        }else if (command.equals("RESETALL", ignoreCase = true))
        {
            for (perso in World.world.getPlayers()) {
                perso.getStats().addOneStat(125, -perso.getStats().getEffect(125))
                perso.getStats().addOneStat(124, -perso.getStats().getEffect(124))
                perso.getStats().addOneStat(118, -perso.getStats().getEffect(118))
                perso.getStats().addOneStat(123, -perso.getStats().getEffect(123))
                perso.getStats().addOneStat(119, -perso.getStats().getEffect(119))
                perso.getStats().addOneStat(126, -perso.getStats().getEffect(126))
                perso.getStatsParcho().getEffects().clear()
                perso.addCapital((perso.getLevel() - 1) * 5 - perso.get_capital())
                SocketManager.GAME_SEND_STATS_PACKET(perso)
            }
            this.sendMessage("Has restablecido a todo el mundo")
            return
        } else if (command.equals("RENAMEPERSO", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 1)
                perso = World.world.getPlayerByName(infos[1])
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }
            if(World.world.getPlayerByName(infos[2]) != null) {
                var mess = "El personaje " + infos[2] + " ya existe."
                this.sendMessage(mess)
                return
            }
            var name = perso.getName()
            perso.setName(infos[2])
            Database.getStatics().playerData.update(perso)
            SocketManager.GAME_SEND_STATS_PACKET(perso)
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso.getCurMap(), perso.getId().toLong())
            SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(perso.getCurMap(), perso)
            this.sendMessage("Has renombrado " + name + " en " + perso.getName() + ".")
            return
        } else if (command.equals("RENAMEGUILDE", ignoreCase = true))
        {
            var ancName = ""
            var newName = ""
            var idGuild = -1
            if (infos.size > 1)
                ancName = infos[1]
            newName = infos[2]
            idGuild = World.world.getGuildByName(ancName)
            if (idGuild == -1) {
                var mess = "El gremio no existe."
                this.sendMessage(mess)
                return
            }
            World.world.getGuild(idGuild).name = newName
            this.sendMessage("Has renombrado el gremio a " + newName + ".")
            return
        } else if (command.equals("SETGUILDRIGHTANDRANK", ignoreCase = true))
        {
            var right = -1
            var rank = -1
            var perso = World.world.getPlayerByName(infos[1])
            if(perso == null) {
                var mess = "El personaje " + infos[1] + " no existe."
                this.sendMessage(mess)
                return
            }

            right = (infos[2]).toInt()
            try {
                rank = (infos[3]).toInt()
            }
            catch (e: Exception){}

            if(right == -1)
                return

            var gP = perso.getGuildMember()
            if(gP != null) {
                if(rank != -1) {
                    gP.setAllRights(rank, (gP.getXpGive()).toByte(), right, perso)
                }
                else{
                    gP.setAllRights(gP.rank, (gP.getXpGive()).toByte(), right, perso)
                }
            }

            return
        } else if (command.equals("RESETGUILDMSG", ignoreCase = true))
        {
            var ancName = ""
            var newName = ""
            var idGuild = -1
            if (infos.size > 1)
                ancName = infos[1]
            newName = infos[2]
            idGuild = World.world.getGuildByName(ancName)
            if (idGuild == -1) {
                var mess = "El gremio no existe."
                this.sendMessage(mess)
                return
            }
            World.world.getGuild(idGuild).setAnnounce("")
            this.sendMessage("Has reiniciado el mensaje del gremio  " + newName + ".")
            return
        } else if (command.equals("A", ignoreCase = true))
        {
            infos = java.util.regex.Pattern.compile(" ").split(msg,  2)
            var prefix = "<b>Server</b>"
            SocketManager.GAME_SEND_Im_PACKET_TO_ALL("116;" + prefix + "~" + infos[1])
            this.sendMessage("Has enviado un mensaje a todo el servidor.")
            return
        } else if (command.equals("MOVEMOB", ignoreCase = true))
        {
            this.getPlayer().getCurMap().onMapMonsterDeplacement()
            this.sendMessage("Has movido un grupo de monstruos.")
            return
        } else if (command.equals("ALLGIFTS", ignoreCase = true))
        {
            var template = -1
            var quantity = 0
            var jp = 0

            try {
                template = (infos[1]).toInt()
                quantity = (infos[2]).toInt()
                jp = (infos[3]).toInt()
            } catch (e: Exception) {
                // ok
                this.sendMessage("Parámetro incorrecto : ALLGIFTS [templateid] [quantity] [jp= 1 o 0]")
                return
            }

            var gift = template.toString() + "," + quantity + "," + jp
            for (account in World.world.getAccounts()) {
                var gifts = Database.getDynamics().giftData.getByAccount(account.id)
                if (gifts!!.isEmpty()) {
                    Database.getDynamics().giftData.update(account.id, gift)
                } else {
                    Database.getDynamics().giftData.update(account.id, gifts + ";" + gift)
                }
            }
            this.sendMessage(World.world.getAccounts().size.toString() + " han recibido el regalo : " + gift + ".")
            return
        } else if (command.equals("GIFTS", ignoreCase = true))
        {
            var name = ""
            var template = -1
            var quantity = 0
            var jp = 0

            try {
                name = infos[1]
                template = (infos[2]).toInt()
                quantity = (infos[3]).toInt()
                jp = (infos[4]).toInt()
            } catch (e: Exception) {
                // ok
                this.sendMessage("Parámetro incorrecto : GIFTS [account] [templateid] [quantity] [jp= 1 o 0]")
                return
            }

            var player = World.world.getPlayerByName(name)
            if (player == null) {
                this.sendMessage("Personaje inexistente.")
                return
            }

            var gift = template.toString() + "," + quantity + "," + jp
            var gifts = Database.getDynamics().giftData.getByAccount(player.getAccount().id)
            if (gifts!!.isEmpty()) {
                Database.getDynamics().giftData.update(player.getAccount().id, gift)
            } else {
                Database.getDynamics().giftData.update(player.getAccount().id, gifts + ";" + gift)
            }
            this.sendMessage(name + " ha recibido el regalo : " + gift + ".")
            return
        } else if (command.equals("SHOWPOINTS", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 1)
                perso = World.world.getPlayerByName(infos[1])
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }

            if(perso.getAccount().webAccount!=null) {

                this.sendMessage(perso.getName() + " posee " + perso.getAccount().webAccount!!.getPoints() + " puntos de tienda.")
            }
            else{
                this.sendMessage(perso.getName() + " no posee puntos de tienda por no estar vinculado a su cuenta web")
            }
            return
        }
        else if (command.equals("REMOVETONICS", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 1)
                perso = World.world.getPlayerByName(infos[1])
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }
            perso.removeAllsToniques()
            return
        }
        else if (command.equals("ADDNPC", ignoreCase = true))
        {
            var id = 0
            try {
                id = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (id == 0 || World.world.getNPCTemplate(id) == null) {
                var str = "NpcID inválido."
                this.sendMessage(str)
                return
            }
            var npc = this.getPlayer().getCurMap().addNpc(id, this.getPlayer().getCurCell()!!.getId(), this.getPlayer().get_orientation())
            SocketManager.GAME_SEND_ADD_NPC_TO_MAP(this.getPlayer()!!.getCurMap(), npc!!)
            var str = "El PNJ ha sido añadido"
            if (this.getPlayer().get_orientation() == 0
                    || this.getPlayer().get_orientation() == 2
                    || this.getPlayer().get_orientation() == 4
                    || this.getPlayer().get_orientation() == 6)
                str += " pero es invisible (orientación diagonal inválida)"
            str += "."
            if (Database.getDynamics().npcData.addOnMap(this.getPlayer().getCurMap().getId().toInt(), id, this.getPlayer().getCurCell()!!.getId(), this.getPlayer().get_orientation(), false))
                this.sendMessage(str)
            else
                this.sendMessage("Error al guardar la posición.")
            return
        } else if (command.equals("DELNPC", ignoreCase = true))
        {
            var id = 0
            try {
                id = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            var npc = this.getPlayer().getCurMap().getNpc(id)
            if (id == 0 || npc == null) {
                var str = "Npc GUID inválido."
                this.sendMessage(str)
                return
            }
            var exC = npc.cellId
            //se el borra del mapa
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getPlayer().getCurMap(), id.toLong())
            this.getPlayer().getCurMap().removeNpcOrMobGroup(id)
            var str = "El PNJ ha sido eliminado."
            if (Database.getDynamics().npcData.delete(this.getPlayer().getCurMap().getId().toInt(), exC))
                this.sendMessage(str)
            else
                this.sendMessage("Error al guardar la posición.")
            return
        } else if (command.equals("SETSTATS", ignoreCase = true))
        {
            var obj: Long = -1
            var stats = ""
            try {
                obj = (infos[1]).toLong()
                stats = infos[2]
            } catch (e: Exception) {
                // ok
            }
            if (obj == -1L || stats.equals("")) {
                this.sendMessage("Los parámetros son inválidos.")
                return
            }
            var `object` = World.world.getGameObject(obj)
            if (`object` == null) {
                this.sendMessage("El objeto no existe.")
                return
            }
            if (stats.equals("-1")) {
                `object`.clearStats()
                SocketManager.GAME_SEND_UPDATE_ITEM(this.getPlayer(), `object`)
            } else {
                `object`.refreshStatsObjet(stats)
                SocketManager.GAME_SEND_UPDATE_ITEM(this.getPlayer(), `object`)
            }
            this.sendMessage("El objeto ha sido modificado con éxito.")
            return
        }
        else if (command.equals("SETSPELLEA", ignoreCase = true))
        {
            var obj = -1
            var type = -1
            try {
                obj = (infos[1]).toInt()
                type = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }
            if (obj == -1 || type == -1) {
                this.sendMessage("Los parámetros son inválidos.")
                return
            }
            var spell = World.world.getSort(obj)
            if (spell == null) {
                this.sendMessage("El hechizo no existe.")
                return
            }
            spell.type = type
            Database.getDynamics().spellData.updateType(spell)
            this.sendMessage("El hechizo ha sido modificado con éxito.")
            return
        }
        else if (command.equals("SETSPELLEOH", ignoreCase = true)) {
            var spellid = -1
            var effectid = -1
            var onhit = ""
            try {
                spellid = (infos[1]).toInt()
                effectid = (infos[2]).toInt()
                onhit = infos[3]
            } catch (e: Exception) {
                // ok
            }
            if (spellid == -1 || effectid == -1) {
                this.sendMessage("Los parámetros son inválidos.")
                return
            }

            var spell = World.world.getSort(spellid)
            if (spell == null) {
                this.sendMessage("El hechizo no existe.")
                return
            }
            var effetType = -1
            var oHtrigger = -1
            for (sG in spell.sortsStats.values) {
                for (sE in sG.effects) {
                    if(sE.effectID == effectid){

                        if(onhit.contains(";")){
                            var table = java.util.regex.Pattern.compile(";").split(onhit)
                            effetType = (table[0]).toInt()
                            sE.isOnHitEffect = false
                            sE.isEndTurnEffect = false
                            sE.isNewTurnEffect = false
                            sE.isDirectEffect = false
                            when (effetType){
                                1 -> {
                                    sE.isOnHitEffect = true
                                    oHtrigger =  (table[1]).toInt()
                                    sE.onHitTrigger = World.world.getEffectTrigger((table[1]).toInt())
                                }
                                2 -> {
                                    sE.isNewTurnEffect = true
                                }
                                3 -> {
                                    sE.isEndTurnEffect = true
                                }
                                else -> {
                                    sE.isDirectEffect = true
                                }
                            }
                        }
                        else{
                            sE.isDirectEffect = true
                            sE.onHitTrigger = null
                        }
                        this.sendMessage("Se ha pasado el efecto "+sE.effectID+ " del hechizo "+spell.name+" grade "+ sG.level+ " a " + onhit )
                    }
                }
            }

            Database.getDynamics().spellData.updateOnHitEffect(spell,effetType,oHtrigger,effectid)
            this.sendMessage("El hechizo ha sido modificado con éxito.")
            return
        }
        else if (command.equals("SETSPELLET", ignoreCase = true)) {
            var spellid = -1
            var effectid = -1
            var targetid = -1
            var targetvalid = intArrayOf(0,1,2,4,8,16,32,64,1024)
            try {
                spellid = (infos[1]).toInt()
                effectid = (infos[2]).toInt()
                targetid = (infos[3]).toInt()
            } catch (e: Exception) {
                // ok
                this.sendMessage("Los parámetros son inválidos.")
                return
            }
            if (spellid == -1 || effectid == -1 || targetid == -1) {
                this.sendMessage("Los parámetros son inválidos.")
                return
            }

            if(!ArrayUtils.contains(targetvalid,targetid)){
                this.sendMessage("Los parámetros son inválidos.")
                return
            }
            var spell = World.world.getSort(spellid)
            if (spell == null) {
                this.sendMessage("El hechizo no existe.")
                return
            }

            for (sG in spell.sortsStats.values) {
                for (sE in sG.effects) {
                    if(sE.effectID == effectid){
                        if(sE.effectTarget != targetid){
                            sE.effectTarget = targetid
                            this.sendMessage("Se ha pasado el efecto "+sE.effectID+ " del hechizo "+spell.name+" grade "+ sG.level+ " a " + targetid )
                        }
                    }
                }
            }
            Database.getDynamics().spellData.updateTargetEffect(spell,targetid,effectid)
            this.sendMessage("El hechizo ha sido modificado con éxito.")
            return
        }
        else if (command.equals("GETSPELLID", ignoreCase = true)) {
            var i = 0
            var spellName = ""
            for (nameconcat in infos) {
                if(i!=0) {
                    if(i==1) {
                        spellName += nameconcat
                    }
                    else{
                        spellName += " "+nameconcat
                    }
                }
                i++
            }

            if (spellName.isEmpty()) {
                this.sendMessage("Los parámetros son inválidos.")
                return
            }

            var spell = World.world.getSpellbyName(spellName)
            if (spell == null) {
                this.sendMessage("El hechizo no existe.")
                return
            }
            else{
                this.sendMessage("el hechizo "+spell.name+" tiene ID :"+spell.spellID)
            }
            return
        }
        else if (command.equals("ADDCELLPARK", ignoreCase = true))
        {
            if (this.getPlayer().getCurMap().getMountPark() == null) {
                this.sendMessage("Sin cercado en tu mapa.")
                return
            }
            this.getPlayer().getCurMap().getMountPark()!!.addCellObject(this.getPlayer().getCurCell()!!.getId())
            Database.getStatics().mountParkData.update(this.getPlayer().getCurMap().getMountPark()!!)
            this.sendMessage("Has añadido la celda al cercado.")
            return
        } else if (command.equals("O", ignoreCase = true))
        {
            var mp = this.getPlayer().getCurMap().getMountPark()
            for (c in this.getPlayer().getCurMap().getCases()) {
                if (c.getObject() != null) {
                    when ((c.getObject()!!.template!!.id).toInt()) {
                        6766, 6767, 6763, 6772 -> {
                            mp!!.door = c.getId()
                            this.sendMessage("Has añadido una puerta al cercado.")
                            return
                        }
                    }
                }
            }
            this.sendMessage("No estás situado sobre la puerta.")
        } else if (command.equals("A1", ignoreCase = true))
        {
            this.getPlayer().getCurMap().getMountPark()!!.setMountCell(this.getPlayer().getCurCell()!!.getId())
            this.sendMessage("Has modificado la celda de spawn del cercado.")
        } else if (command.equals("B1", ignoreCase = true))
        {
            this.getPlayer().getCases = true
            this.sendMessage("Has activado el getCases.")
        } else if (command.equals("C1", ignoreCase = true))
        {
            this.getPlayer().getCases = false
            this.getPlayer().getCurMap().getMountPark()!!.setCellObject(this.getPlayer().thisCases)
            this.getPlayer().thisCases.clear()
            Database.getStatics().mountParkData.update(this.getPlayer().getCurMap().getMountPark()!!)
            this.sendMessage("Has aplicado las nuevas casillas al cercado.")
        } else if (command.equals("RELOADDROP", ignoreCase = true))
        {
            World.world.reloadDrops()
            this.sendMessage("La recarga de los drops se ha efectuado.")
            return
        } else if (command.equals("RELOADENDFIGHT", ignoreCase = true))
        {
            World.world.reloadEndFightActions()
            this.sendMessage("La recarga de los endfights se ha efectuado.")
            return
        } else if (command.equals("RELOADHOUSE", ignoreCase = true))
        {
            World.world.reloadHouses()
            this.sendMessage("La recarga de las casas se ha efectuado.")
            return
        } else if (command.equals("RELOADCOFFRE", ignoreCase = true))
        {
            World.world.reloadTrunks()
            this.sendMessage("La recarga de los cofres se ha efectuado.")
            return
        }
        else if (command.equals("RELOADTITRE", ignoreCase = true))
        {
            World.world.reloadTitres()
            this.sendMessage("La recarga de los títulos se ha efectuado.")
            return
        }  else if (command.equals("RELOADACTION", ignoreCase = true))
        {
            World.world.reloadObjectsActions()
            this.sendMessage("La recarga de las acciones se ha efectuado.")
            return
        } else if (command.equals("RELOADMAP", ignoreCase = true))
        {
            World.world.reloadMaps()
            this.sendMessage("La recarga de los mapas se ha efectuado.")
            return
        } else if (command.equals("RELOADMOUNTPARK", ignoreCase = true))
        {
            var i = (infos[1]).toInt()
            World.world.reloadMountParks(i)
            this.sendMessage("La recarga del cercado " + i + " se ha efectuado.")
            return
        } else if (command.equals("RELOADNPC", ignoreCase = true))
        {
            try {
                World.world.reloadNpcs()
            } catch (e: Exception) {
                log.error("Error en command", e)
                this.sendMessage(uncheckedCast(e.message))
            }
            this.sendMessage("La recarga de los NPCs se ha efectuado.")
            return
        } else if (command.equals("RELOADSPELL", ignoreCase = true))
        {
            World.world.reloadSpells()
            this.sendMessage("La recarga de los hechizos se ha efectuado.")
            return
        } else if (command.equals("RELOADITEM", ignoreCase = true))
        {
            World.world.reloadItems()
            this.sendMessage("La recarga de los objetos se ha efectuado.")
            return
        } else if (command.equals("RELOADMONSTER", ignoreCase = true))
        {
            World.world.reloadMonsters()
            this.sendMessage("La recarga de los monstruos se ha efectuado.")
            return
        } else if (command.equals("RELOADQUEST", ignoreCase = true))
        {
            World.world.reloadQuests()
            this.sendMessage("La recarga de las misiones se ha efectuado.")
            return
        } else if (command.equals("RELOADADMIN", ignoreCase = true))
        {
            Command.reload()
            Group.reload()
            World.world.reloadPlayerGroup()
            this.sendMessage("La recarga de los comandos y los grupos ha sido efectuada.")
            return
        } else if (command.equals("CONVERT", ignoreCase = true))
        {
            try {
                this.sendMessage(java.lang.Long.toHexString(infos[1].toLong()))
                this.sendMessage(java.lang.Long.toString(infos[1].toLong(), 16))
            } catch (e: Exception) {
                this.sendMessage(java.lang.Long.toString(infos[1].toLong(), 16))
            }
            return
        } else if (command.equals("LISTTYPE", ignoreCase = true))
        {
            var s = ""
            for (obj in World.world.getObjTemplates())
                if (obj.getType() == (infos[1]).toInt())
                    s += obj.getId().toString() + ","
            this.sendMessage(s)
            return
        } else if (command.equals("EMOTE", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var emoteId = 0
            try {
                emoteId = ((infos[1]).toByte()).toInt()
                perso = World.world.getPlayerByName(infos[2])
            } catch (e: Exception) {
                // ok
            }
            if (perso == null)
                perso = this.getPlayer()
            this.getPlayer().addStaticEmote(emoteId)
            this.sendMessage("El emote " + emoteId + " añadido al jugador " + perso.getName() + ".")
            return
        } else if (command.equals("DELNPCITEM", ignoreCase = true))
        {
            var npcGUID = 0
            var itmID = -1
            try {
                npcGUID = (infos[1]).toInt()
                itmID = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }

            var map = this.getPlayer().getCurMap()
            var npc = map.getNpc(npcGUID)
            var npcTemplate: NpcTemplate? = null
            if (npc == null)
                npcTemplate = World.world.getNPCTemplate(npcGUID)
            else
                npcTemplate = npc.template
            if (npcGUID == 0 || itmID == -1 || npcTemplate == null) {
                var str = "NpcGUID o itemID inválido."
                this.sendMessage(str)
                return
            }
            var str = ""
            if (npcTemplate.removeItemVendor(itmID))
                str = "El objeto ha sido retirado."
            else
                str = "El objeto no ha sido retirado."
            this.sendMessage(str)
            Database.getDynamics().npcTemplateData.update(npcTemplate)
            return
        } else if (command.equals("ADDNPCITEM", ignoreCase = true))
        {
            var npcGUID = 0
            var itmID = -1
            try {
                npcGUID = (infos[1]).toInt()
                itmID = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }

            var map = this.getPlayer().getCurMap()
            var npc = map.getNpc(npcGUID)
            var npcTemplate: NpcTemplate? = null
            if (npc == null)
                npcTemplate = World.world.getNPCTemplate(npcGUID)
            else
                npcTemplate = npc.template
            var item = World.world.getObjTemplate(itmID)
            if (npcGUID == 0 || itmID == -1 || npcTemplate == null
                    || item == null) {
                var str = "NpcGUID o itemID inválido."
                this.sendMessage(str)
                return
            }
            var str = ""
            if (npcTemplate.addItemVendor(item))
                str = "El objeto ha sido añadido."
            else
                str = "El objeto no ha sido añadido."
            this.sendMessage(str)
            Database.getDynamics().npcTemplateData.update(npcTemplate)
            return
        } else if (command.equals("LISTEXTRA", ignoreCase = true))
        {
            var mess = "Lista de monstruos extra :"
            for (i in World.world.getExtraMonsterOnMap().entries)
                mess += "\n- " + i.key + " está en el mapa : " + i.value.getId()
            if (World.world.getExtraMonsterOnMap().size <= 0)
                mess = "No existe ningún monstruo extra."
            this.sendMessage(mess)
            return
        } else if (command.equals("CREATEGUILD", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            if (infos.size > 1) {
                perso = World.world.getPlayerByName(infos[1])
            }
            if (perso == null) {
                var mess = "El personaje no existe."
                this.sendMessage(mess)
                return
            }

            if (!perso.isOnline()) {
                var mess = "El personaje " + perso.getName() + " no está conectado."
                this.sendMessage(mess)
                return
            }
            if (perso.getGuild() != null || perso.getGuildMember() != null) {
                var mess = "El personaje " + perso.getName() + " ya tiene un gremio."
                this.sendMessage(mess)
                return
            }
            SocketManager.GAME_SEND_gn_PACKET(perso)
            var mess = perso.getName() + ": Panel de creación de gremio abierto."
            this.sendMessage(mess)
            return
        } else if (command.equals("SEND", ignoreCase = true))
        {
            SocketManager.send(this.getClient()!!, msg.substring(5))
            this.sendMessage("El paquete ha sido enviado : " + msg.substring(5))
            return
        } else if (command.equals("SENDTOMAP", ignoreCase = true))
        {
            SocketManager.sendPacketToMap(this.getPlayer().getCurMap(), infos[1])
            this.sendMessage("El paquete ha sido enviado : " + msg.substring(10))
            return
        } else if (command.equals("SENDTO", ignoreCase = true))
        {
            var perso: Player? = null
            try {
                perso = World.world.getPlayerByName(infos[1])
            } catch (e: Exception) {
                // ok
            }
            if (perso == null) {
                this.sendMessage("El nombre del personaje es incorrecto.")
                return
            }
            SocketManager.send(World.world.getPlayerByName(infos[1]), msg.substring(8 + infos[1].length))
            this.sendMessage("El paquete ha sido enviado : " + msg.substring(8 + infos[1].length) + " e " + infos[1] + ".")
            return
        } else if (command.equals("TITRE", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            var TitleID = 0
            try {
                TitleID = ((infos[1]).toByte()).toInt()
                perso = World.world.getPlayerByName(infos[2])
            } catch (e: Exception) {
                // ok
            }

            if (perso == null) {
                perso = this.getPlayer()
            }

            perso.set_title(TitleID)
            if(perso.haveTitrebyID(TitleID)){
                perso.setAllTitle(""+TitleID)
            }

            this.sendMessage("Has modificado el título de " + perso.getName() + ".")
            Database.getStatics().playerData.update(perso)
            if (perso.getFight() == null)
                SocketManager.GAME_SEND_ALTER_GM_PACKET(perso.getCurMap(), perso)
            return
        } else if (command.equals("POINTS", ignoreCase = true))
        {
            var count = 0
            try {
                count = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
                this.sendMessage("Valor incorrecto.")
                return
            }
            if (count == 0) {
                this.sendMessage("Valor inútil.")
                return
            }
            var perso: Player? = this.getPlayer()
            if (infos.size == 3)//Si el nombre del personaje es specifie
            {
                var name = infos[2]
                perso = World.world.getPlayerByName(name)
                if (perso == null)
                    perso = this.getPlayer()
            }
            if(perso!!.getAccount().webAccount == null){
                var mess = "No puedes atribuir PB a alguien que no ha vinculado su cuenta web."
                this.sendMessage(mess)
                return
            }
            var pointtotal = perso!!.getAccount().webAccount!!.getPoints() + count
            if (pointtotal < 0)
                pointtotal = 0
            if (pointtotal > 50000)
                pointtotal = 50000
            if(Config.INSTANCE.AZURIOM) {
                perso!!.getAccount().webAccount!!.setPoints(pointtotal)
            }
            else{
                perso!!.getAccount().oldpoints = pointtotal
            }

            if (perso!!.isOnline())
                SocketManager.GAME_SEND_STATS_PACKET(perso!!)
            var mess = "Acabas de dar " + count + " puntos de tienda y " + perso!!.getName() + "."
            this.sendMessage(mess)
            return
        } else if (command.equals("ITEMTYPE", ignoreCase = true))
        {
            var type = 0
            try {
                type = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            for (obj in World.world.getObjTemplates()) {
                if (obj.getType() == type) {
                    var addObj = obj.createNewItem(1, true,0)
                    if(this.getPlayer().addObjet(addObj!!, true))
                        World.world.addGameObject(addObj, true)
                }
            }
            this.sendMessage("Tienes todos los objetos de tipo " + type + " en tu inventario.")
            return
        } else if (command.equals("FULLMORPH", ignoreCase = true))
        {
            this.getPlayer().setFullMorph(10, false, false)
            this.sendMessage("Has sido transformado en crocoburio.")
            return
        } else if (command.equals("UNFULLMORPH", ignoreCase = true))
        {
            var pseudo = ""
            try {
                pseudo = infos[1]
            } catch (e: Exception) {
                // ok
            }
            var p = World.world.getPlayerByName(pseudo)
            if (p == null)
                p = this.getPlayer()
            p.unsetFullMorph()
            this.sendMessage("Has transformado a la forma original " + p.getName() + ".")
            return
        } else if (command.equals("PETSRES", ignoreCase = true))
        {
            var objID: Long = 1
            try {
                objID = infos[1].toLong()
            } catch (e: Exception) {
                // ok
            }

            var p = World.world.getPetsEntry(objID)
            if (p == null) {
                this.sendMessage("La mascota no existe.")
                return
            }
            p.resurrection()
            this.sendMessage("Has resucitado a la mascota.")
            SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(this.getPlayer()!!, World.world.getGameObject(objID)!!)
            return
        } else if (command.equals("SETGROUPE", ignoreCase = true))
        {
            var id: Int = 0
            try {
                id = (infos[1]).toInt()
            } catch (e: Exception) {
                this.sendErrorMessage("El grupo especificado no es válido (es un número).")
                return
            }

            var group = Group.getGroupeById(id)
            if(id == -1) {
                if (infos.size > 2) {
                    var player = World.world.getPlayerByName(infos[2])
                    if (player != null) {
                        player.setGroupe(uncheckedCast<Group>(null), true)
                        player.send("BAIC")
                        Database.getStatics().playerData.updateGroupe(id, infos[2])
                        this.sendMessage("El jugador " + infos[2] + " ha sido quitado de su grupo admin correctamente.")
                    }
                } else {
                    this.sendMessage("Ningún jugador especificado, no se puede cambiar nada.")
                }
            } else
            if(group == null) {
                this.sendErrorMessage("El grupo especificado no es válido :")
                for (gp in Group.getGroups()) {
                    this.sendMessage("-> " + gp.id + " - " + gp.name)
                }
            } else {
                if (infos.size > 2) {
                    var player = World.world.getPlayerByName(infos[2])
                    if (player != null) {
                        player.setGroupe(group, true)
                        player.send("BAIO")
                        Database.getStatics().playerData.updateGroupe(id, infos[2])
                        this.sendMessage("El jugador " + infos[2] + " ha sido asignado al grupo " + group.name + " correctamente.")
                    }
                } else {
                    this.sendMessage("Ningún jugador especificado, no se puede cambiar nada.")
                }
            }
            return
        } else if (command.equals("SETFREEPLACE", ignoreCase = true))
        {
            //GameServer.freePlace = (infos[1]).toInt()
            this.sendMessage("")
            return
        } else if (command.equals("SHOWRIGHTGROUPE", ignoreCase = true))
        {
            var groupe = -1
            var cmd = ""
            try {
                groupe = (infos[1]).toInt()
                cmd = infos[2]
            } catch (e: Exception) {
                // ok
            }

            var g: Group? = null
            if (groupe > 0)
                g = Group.getGroupeById(groupe)
            if (g == null) {
                var str = "El grupo es inválido."
                this.sendMessage(str)
                return
            }

            var c = g.getCommands()
            if (cmd.equals("", ignoreCase = true)) {
                this.sendMessage("\nComandos disponibles para el grupo " + g.name + " :\n")
                for (co in c) {
                    var args = if ((co!!.getArguments()[1] != null && !co.getArguments()[1]!!.equals("", ignoreCase = true))) (" + " + co.getArguments()[1]) else ("")
                    var desc = if ((co!!.getArguments()[2] != null && !co.getArguments()[2].equals("", ignoreCase = true))) (co.getArguments()[2]) else ("")
                    this.sendMessage("<u>" + co.getArguments()[0] + args + "</u> - " + desc)
                }
            } else {
                this.sendMessage("\nComandos buscados para el grupo " + g.name + " :\n")
                for (co in c) {
                    if (co!!.getArguments()[0].contains(cmd!!.uppercase())) {
                        var args = if ((co!!.getArguments()[1] != null && !co.getArguments()[1]!!.equals("", ignoreCase = true))) (" + " + co.getArguments()[1]) else ("")
                        var desc = if ((co!!.getArguments()[2] != null && !co.getArguments()[2].equals("", ignoreCase = true))) (co.getArguments()[2]) else ("")
                        this.sendMessage("<u>" + co.getArguments()[0] + args + "</u> - " + desc)
                    }
                }
            }
            return
        } else if (command.equals("INV", ignoreCase = true))
        {
            var size = this.getPlayer().get_size()
            var perso: Player? = this.getPlayer()
            if (size == 0) {
                if (perso!!.getGfxId() == 8008)
                    perso!!.set_size(150)
                else
                    perso!!.set_size(100)
                perso!!.setInvisible(false)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso!!.getCurMap(), perso!!.getId().toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(perso!!.getCurMap(), perso)
                this.sendMessage("Eres visible.")
            } else {
                perso!!.setInvisible(true)
                perso!!.set_size(0)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso!!.getCurMap(), perso!!.getId().toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(perso!!.getCurMap(), perso)
                this.sendMessage("Eres invisible.")
            }
            return
        } else if (command.equals("INCARNAM", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            perso!!.teleport((10292).toShort(), 284)
            this.sendMessage("Has sido teletransportado a Incarnam.")
            return
        } else if (command.equals("ASTRUB", ignoreCase = true))
        {
            var perso: Player? = this.getPlayer()
            perso!!.teleport((7411).toShort(), 311)
            this.sendMessage("Has sido teletransportado a Astrub.")
            return
        } else if (command.equals("DELQUEST", ignoreCase = true))
        {
            var id = -1
            var perso = ""
            try {
                id = (infos[1]).toInt()
                perso = infos[2]
            } catch (e: Exception) {
                // ok
            }

            if (id == -1 || perso.equals("", ignoreCase = true)) {
                this.sendMessage("Uno de los parámetros es inválido.")
                return
            }
            var p = World.world.getPlayerByName(perso)
            var q = Quest.getQuestById(id)
            if (p == null || q == null) {
                this.sendMessage("La misión o el jugador es inencontrable.")
                return
            }
            var qp = p.getQuestPersoByQuest(q)
            if (qp == null) {
                this.sendMessage("El personaje no tiene la misión.")
                return
            }
            p.delQuestPerso(qp.id)
            if (qp.removeQuestPlayer()) {
                Database.getStatics().playerData.update(p)
                this.sendMessage("La misión ha sido eliminada en el personaje " + perso + ".")
            } else
                this.sendMessage("Se ha producido un problema.")
            return
        } else if (command.equals("ADDQUEST", ignoreCase = true))
        {
            var id = -1
            var perso = ""
            try {
                id = (infos[1]).toInt()
                perso = infos[2]
            } catch (e: Exception) {
                // ok
            }

            if (id == -1 || perso.equals("", ignoreCase = true)) {
                this.sendMessage("Uno de los parámetros es inválido.")
                return
            }
            var p = World.world.getPlayerByName(perso)
            var q = Quest.getQuestById(id)
            if (p == null || q == null) {
                this.sendMessage("La misión o el jugador es inencontrable.")
                return
            }
            var qp = p.getQuestPersoByQuest(q)
            if (qp != null) {
                this.sendMessage("El personaje ya tiene la misión.")
                return
            }
            q.applyQuest(p)
            qp = p.getQuestPersoByQuest(q)
            if (qp == null) {
                this.sendMessage("Se ha producido un error.")
                return
            }
            this.sendMessage("La misión ha sido añadida en el personaje " + perso + ".")
            return
        } else if (command.equals("FINISHQUEST", ignoreCase = true))
        {
            var id = -1
            var perso = ""
            try {
                id = (infos[1]).toInt()
                perso = infos[2]
            } catch (e: Exception) {
                // ok
            }

            if (id == -1 || perso.equals("", ignoreCase = true)) {
                this.sendMessage("Uno de los parámetros es inválido.")
                return
            }
            var p = World.world.getPlayerByName(perso)
            var q = Quest.getQuestById(id)
            if (p == null || q == null) {
                this.sendMessage("La misión o el jugador es inencontrable.")
                return
            }
            var qp = p.getQuestPersoByQuest(q)
            if (qp == null) {
                this.sendMessage("El personaje no tiene la misión.")
                return
            }
            for (e in q.questSteps) {
                q.updateQuestData(p, true, e.validationType)
            }
            Database.getStatics().playerData.update(p)
            this.sendMessage("La misión ha sido terminada en el personaje " + perso + ".")
            return
        } else if (command.equals("SKIPQUEST", ignoreCase = true))
        {
            var id = -1
            var perso = ""
            try {
                id = (infos[1]).toInt()
                perso = infos[2]
            } catch (e: Exception) {
                // ok
            }

            if (id == -1 || perso.equals("", ignoreCase = true)) {
                this.sendMessage("Uno de los parámetros es inválido.")
                return
            }
            var p = World.world.getPlayerByName(perso)
            var q = Quest.getQuestById(id)
            if (p == null || q == null) {
                this.sendMessage("La misión o el jugador es inencontrable.")
                return
            }
            var qp = p.getQuestPersoByQuest(q)
            if (qp == null) {
                this.sendMessage("El personaje no tiene la misión.")
                return
            }
            for (e in q.questSteps) {
                if (qp.isQuestStepIsValidate(e))
                    continue
                q.updateQuestData(p, true, e.validationType)
            }
            Database.getStatics().playerData.update(p)
            this.sendMessage("La misión pasó a la etapa siguiente en el personaje " + perso + ".")
            return
        } else if (command.equals("ITEMQUEST", ignoreCase = true))
        {
            var id = -1
            try {
                id = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (id == -1) {
                this.sendMessage("El parámetro es inválido.")
                return
            }
            var q = Quest.getQuestById(id)
            if (q == null) {
                this.sendMessage("La misión no se encuentra.")
                return
            }

            for (e in q.questSteps) {
                for (entry in e.getItemNecessaryList().entries) {
                    var objT = World.world.getObjTemplate(entry.key)
                    var qua = entry.value
                    var obj = objT!!.createNewItem(qua, false,0)
                    if(this.getPlayer().addObjet(obj!!, true))
                        World.world.addGameObject(obj, true)
                    SocketManager.GAME_SEND_Im_PACKET(this.getPlayer(), "021;" + qua + "~" + objT!!.getId())
                    if (objT!!.getType() == 32) // Si el drop es una mascotte, se el añade ! :)
                    {
                        this.getPlayer().setMascotte(entry.key)
                    }
                }
            }
            this.sendMessage("Has recibido todos los items necesarios para la misión.")
            return
        } else if (command.equals("SHOWFIGHTPOS", ignoreCase = true))
        {
            var mess = "Lista de StartCell [teamID][cellID]:"
            this.sendMessage(mess)
            var places = this.getPlayer().getCurMap().getPlaces()
            if (places.indexOf('|') == -1 || places.length < 2) {
                mess = "Las plazas no han sido definidas"
                this.sendMessage(mess)
                return
            }
            var team0 = ""
            var team1 = ""
            var p = java.util.regex.Pattern.compile("\\|").split(places)
            try {
                team0 = p[0]
            } catch (e: Exception) {
                // ok
            }

            try {
                team1 = p[1]
            } catch (e: Exception) {
                // ok
            }

            mess = "Team 0 : "
            for (a in 0..team0.length - 2 step 2) {
                var code = team0.substring(a, a + 2)
                mess += World.world.getCryptManager().cellCode_To_ID(code).toString() + ","
            }
            this.sendMessage(mess)
            mess = "Team 1 : "
            for (a in 0..team1.length - 2 step 2) {
                var code = team1.substring(a, a + 2)
                mess += World.world.getCryptManager().cellCode_To_ID(code).toString() + ","
            }
            this.sendMessage(mess)
            /*"ADD_CELL_FIGHT", "AGREGAR_CELDA_PELEA", "ADD_CELDA_PELEA", "ADD_POS_FIGHT", "AGREGAR_POS_PELEA", "ADD_FIGHT_POS"*/
        } else if (command.equals("ADDFIGHTPOS", ignoreCase = true) || command.equals("ADD_FIGHT_POS", ignoreCase = true))
        {
            var team = -1
            var cell = -1
            try {
                team = (infos[1]).toInt()
                cell = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (team < 0 || team > 2) {
                var str = "Equipo o cellID incorrectos"
                this.sendMessage(str)
                return
            }
            if(team == 2) {
                team = 0
            }
            if(team == 1)
            {
                team = 1
            }
            if (cell < 0
                    || this.getPlayer().getCurMap().getCase(cell) == null
                    || !this.getPlayer().getCurMap().getCase(cell)!!.isWalkable(true)) {
                cell = this.getPlayer().getCurCell()!!.getId()
            }
            var places = this.getPlayer().getCurMap().getPlaces()
            var p = java.util.regex.Pattern.compile("\\|").split(places)
            var already = false
            var team0 = ""
            var team1 = ""
            try {
                team0 = p[0]
            } catch (e: Exception) {
                // ok
            }

            try {
                team1 = p[1]
            } catch (e: Exception) {
                // ok
            }

            for (a in 0..team0.length - 2 step 2)
                if (cell == World.world.getCryptManager().cellCode_To_ID(team0.substring(a, a + 2)))
                    already = true
            for (a in 0..team1.length - 2 step 2)
                if (cell == World.world.getCryptManager().cellCode_To_ID(team1.substring(a, a + 2)))
                    already = true
            if (already) {
                this.sendMessage("La casilla ya está en la lista")
                return
            }
            if (team == 0)
                team0 += World.world.getCryptManager().cellID_To_Code(cell)
            else if (team == 1)
                team1 += World.world.getCryptManager().cellID_To_Code(cell)
            var newPlaces = team0 + "|" + team1
            this.getPlayer().getCurMap().setPlaces(newPlaces)
            if (!Database.getDynamics().mapData.update(this.getPlayer().getCurMap()))
                return
            SocketManager.send(getPlayer(), "GDZ|-" + cell + ";0;4|-\$celdaID;0;11")
            var numb = 0
            if(team == 1)
            {
                numb = 4
            }
            else
            {
                numb = 11
            }
            SocketManager.send(getPlayer(), "GDZ|+" + cell + ";0;" + numb)
            this.sendMessage("Las posiciones han sido modificadas (" + newPlaces + ")")
        } else if (command.equals("DELFIGHTPOS", ignoreCase = true))
        {
            var cell = -1
            try {
                cell = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }

            if (cell < 0 || this.getPlayer().getCurMap().getCase(cell) == null) {
                cell = this.getPlayer().getCurCell()!!.getId()
            }
            var places = this.getPlayer().getCurMap().getPlaces()
            var p = java.util.regex.Pattern.compile("\\|").split(places)
            var newPlaces = ""
            var team0 = ""
            var team1 = ""
            try {
                team0 = p[0]
            } catch (e: Exception) {
                // ok
            }

            try {
                team1 = p[1]
            } catch (e: Exception) {
                // ok
            }

            for (a in 0..team0.length - 2 step 2) {
                var c = p[0].substring(a, a + 2)
                if (cell == World.world.getCryptManager().cellCode_To_ID(c))
                    continue
                newPlaces += c
            }
            newPlaces += "|"
            for (a in 0..team1.length - 2 step 2) {
                var c = p[1].substring(a, a + 2)
                if (cell == World.world.getCryptManager().cellCode_To_ID(c))
                    continue
                newPlaces += c
            }
            this.getPlayer().getCurMap().setPlaces(newPlaces)
            if (!Database.getDynamics().mapData.update(this.getPlayer().getCurMap()))
                return
            this.sendMessage("Las posiciones han sido modificadas (" + newPlaces + ")")
        } else if (command.equals("DELALLFIGHTPOS", ignoreCase = true))
        {
            this.getPlayer().getCurMap().setPlaces("")
            if (!Database.getDynamics().mapData.update(this.getPlayer().getCurMap()))
                return
            this.sendMessage("¡Las posiciones han sido puestas a cero!")
        } else if (command.equals("ADDMOBSUBAREA", ignoreCase = true))
        {
            var monsters = ""
            var mess = ""
            if (infos.size > 1)
                monsters = infos[1]
            else {
                mess = "Falta el primer argumento."
                this.sendMessage(mess)
                return
            }

            var perso: Player? = this.getPlayer()
            var map = perso!!.getCurMap()
            var subArea = map.getSubArea()
            var maps = subArea!!.maps
            var i = 0
            var y = 0
            for (m in maps) {
                if (m.getPlaces().equals("", ignoreCase = true)
                        || m.getPlaces().equals("|", ignoreCase = true)) {

                    m.setMobPossibles("")
                    Database.getDynamics().mapData.updateMonster(m, "")
                    y++
                } else {
                    m.setMobPossibles(monsters)
                    Database.getDynamics().mapData.updateMonster(m, monsters)
                    i++
                }
                m.refreshSpawns()
            }

            mess = i.toString() + " mapas han sido modificados y refrescados. " + y + "mapas modificados sin monstruos y refresh."
            this.sendMessage(mess)
        } else if (command.equals("GSMOBSUBAREA", ignoreCase = true))
        {
            var maxGroup: Byte = 0
            var minSize: Byte = 0
            var fixSize: Byte = 0
            var maxSize: Byte = 0
            var def: Byte = -1
            var mess = ""
            if (infos.size > 4) {
                maxGroup = infos[1].toByte()
                minSize = infos[2].toByte()
                fixSize = infos[3].toByte()
                maxSize = infos[4].toByte()
            } else {
                mess = "Faltan los argumentos."
                this.sendMessage(mess)
                return
            }

            var perso: Player? = this.getPlayer()
            var map = perso!!.getCurMap()
            var subArea = map.getSubArea()
            var maps = subArea!!.maps
            var i = 0
            var y = 0
            for (m in maps) {
                if (m.getPlaces().equals("", ignoreCase = true)
                        || m.getPlaces().equals("|", ignoreCase = true)) {
                    m.setGs(def, def, def, def)
                    Database.getDynamics().mapData.updateGs(m)
                    y++
                } else {
                    m.setGs(maxGroup, minSize, fixSize, maxSize)
                    Database.getDynamics().mapData.updateGs(m)
                    i++
                }
                m.refreshSpawns()
            }

            mess = i.toString() + " mapas han sido modificados y refrescados. " + y + " mapas han sido modificados a -1 en todas partes y refrescados."
            this.sendMessage(mess)
        } else if (command.equals("FINDEXTRAMONSTER", ignoreCase = true))
        {
            var extras = World.world.getExtraMonsters()
            for (entry in extras.entries) {
                var idMob = entry.key
                for (map in World.world.getMaps())
                    map.getMobPossibles().stream().filter { mob -> mob.template.getId() == idMob }.forEach { mob -> this.sendMessage("Mapa con extraMonster : " + map.getId() + " -> " + idMob + ".") }
            }
            this.sendMessage("Búsqueda terminada y mostrada en consola.")
        } else if (command.equals("GETAREA", ignoreCase = true))
        {
            var subArea = -1
            var area = -1
            var superArea = -1
            try {
                subArea = this.getPlayer().getCurMap().getSubArea()!!.id
                area = this.getPlayer().getCurMap().getSubArea()!!.area!!.id
                superArea = this.getPlayer().getCurMap().getSubArea()!!.area!!.superArea
            } catch (e: Exception) {
                // ok
            }
            this.sendMessage("subArea : " + subArea + "\nArea : " + area + "\nsuperArea : " + superArea)
        } else if (command.equals("PANEL_ADMIN", ignoreCase = true))
        {
            try {
                var mapa2 = this.getPlayer().getCurMap()
                var packet = StringBuilder()
                packet.append("ÑP").append(mapa2.getCapabilitiesCompiled().toString()).append("|").append(mapa2.getMaxGroupNumb()).append("|").append(mapa2.getMaxSize()).append("|").append(mapa2.getMaxMerchant())
                SocketManager.send(getPlayer().getGameClient(), packet.toString())
            } catch (e: Exception) {
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha detectado una excepción")
            }
        } else if (command.equals("MAPA_PARAMETROS", ignoreCase = true))
        {
            var cantShort = ""
            try {
                    cantShort = infos[1]
            } catch (ignored: Exception) {
            }

            getPlayer().getCurMap().setCapabilities((cantShort).toShort())
            Database.getDynamics().mapData.updateCapabilities(getPlayer().getCurMap())
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Los parámetros del mapa han sido bien modificados")
        } else if (command.equals("ELIMINAR_POSICIONES", ignoreCase = true))
        {
            getPlayer().getCurMap().SuppFightCell()
            if (!Database.getDynamics().mapData.updateFightCells(getPlayer().getCurMap())) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "¡Se ha producido un error al guardar en la BDD!")
            } else {
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Las posiciones de combate han sido eliminadas.")
            }
        } else if (command.equals("BORRAR_MOBS", ignoreCase = true))
        {
            getPlayer().getCurMap().deleteMobsOnMap()
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Eliminación de los Grupos de Monstruos Normales conseguida.")
        } else if(command.equals("BORRAR_MOBS_FIJOS", ignoreCase = true))
        {
            getPlayer().getCurMap().deleteMobsFixOnMap()
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Eliminación de los Grupos de Monstruos Fijos conseguida.")
        }else if(command.equals("MAX_MOBS_POR_GRUPO", ignoreCase = true))
            try {
                var limite = 0
                try {
                    limite = ((infos[1]).toByte()).toInt()
                } catch (ignored: Exception) {
                }

                if (limite <= 0) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos incorrectos")
                    return
                }
                getPlayer().getCurMap().setMaxGroupLimit(limite.toByte())
                if (!Database.getDynamics().mapData.updateMaxSizeGroup(getPlayer().getCurMap(), limite.toByte())) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido un error al actualizar la BDD")
                    return
                }
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "La map " + getPlayer().getCurMap().getId() + " ahora tiene un límite de tamaño de grupo de monstruos de " + limite)
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido una excepción en el comando")
        }
        else if(command.equals("ADD_ACTION_END_FIGHT", ignoreCase = true))
            try {
                var tipo = 0
                var accionID = 0
                var args = ""
                var condicion = ""
                var descripcion = ""
                var strB = StringBuilder()
                try {
                    tipo = (infos[1]).toInt()
                    accionID = (infos[2]).toInt()
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos inválidos")
                    return
                }

                if (infos.size > 3) {
                    args = infos[3]
                    if(!args.contains(",")){
                        SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Destino inválido")
                        return
                    }

                    var params = java.util.regex.Pattern.compile(",").split(args)
                    try {
                        var MapDest = (params[0]).toInt()
                        var CellDest = (params[1]).toInt()
                    } catch (e: Exception) {
                        SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Destino inválido")
                        return
                    }
                }
                else{
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Destino inválido")
                    return
                }


                if (infos.size > 4) {
                    condicion = infos[4]
                }

                try {
                    if (infos.size > 5) {
                        descripcion = infos[5]
                    }
                } catch (ignored: Exception) {
                }

                var mapa = getPlayer().getCurMap()
                try {
                    if (infos.size > 6) {
                        mapa = World.world.getMap((infos[6]).toShort())!!
                    }
                } catch (ignored: Exception) {
                }


                mapa.addEndFightAction(tipo, Action(accionID, args, "", mapa))
                strB.append("La acción de combate final ha sido añadida, mapID: ").append(mapa.getId()).append(", type: ").append(tipo).append(", actionID: ").append(accionID).append(", args: ").append(args).append(" condition: ").append(condicion)
                if (Database.getDynamics().endFightActionData.add(mapa.getId().toInt(), tipo, accionID, args, condicion)) {
                    strB.append(" en la BDD")
                }
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), strB.toString())
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha detectado una excepción.")
        }
        else if(command.equals("MODIFICAR_NPC", ignoreCase = true))
            try {
                var id = 0
                var sexo: Byte = 1
                var escalaX: Short = 100
                var escalaY: Short = 100
                var gfxID = 9999
                var color1 = -1
                var color2 = -1
                var color3 = -1
                var arma = 0
                var sombrero = 0
                var capa = 0
                var mascota = 0
                var escudo = 0
                try {
                    id = (infos[1]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    sexo = infos[2].toByte()
                } catch (ignored: Exception) {
                }

                try {
                    escalaX = infos[3].toShort()
                } catch (ignored: Exception) {
                }

                try {
                    escalaY = infos[4].toShort()
                } catch (ignored: Exception) {
                }

                try {
                    gfxID = ((infos[5]).toShort()).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    color1 = (infos[6]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    color2 = (infos[7]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    color3 = (infos[8]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    arma = (infos[9]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    sombrero = (infos[10]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    capa = (infos[11]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    mascota = (infos[12]).toInt()
                } catch (ignored: Exception) {
                }

                try {
                    escudo = (infos[13]).toInt()
                } catch (ignored: Exception) {
                }

                var npcMod = World.world.getNPCTemplate(id)
                if (npcMod == null) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "NPC $id no existe")
                }
                npcMod!!.ModifyNPC(sexo, escalaX, escalaY, gfxID, color1, color2, color3)
                npcMod!!.setAccesories(arma, sombrero, capa, mascota, escudo)
                Database.getDynamics().npcTemplateData.updateNPCSkin(npcMod)
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "La modificación del NPC " + id + " ha funcionado. características, GFX: " + gfxID + " SEX: " + sexo + " TAILLE X: " + escalaX + " TAILLE Y: " + escalaY + " COLOR1: " + color1 + " COLOR2: " + color2 + " COLOR3: " + color3 + " ACCES: " + npcMod!!.accessories)
                SocketManager.ENVIAR_M145_MENSAJE_PANEL_INFORMACION(getPlayer(), "¡¡MODIFICADOR DE NPC!! :D")
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido un error en el comando")
        }
        else if(command.equals("MODIFICAR_STATS_MOB", ignoreCase = true))
            try {
                var id = 0
                var grado: Byte = 0
                var stats = ""
                try {
                    id = (infos[1]).toInt()
                    grado = infos[2].toByte()
                    stats = infos[3]
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos incorrectos")
                    return
                }

                var mobModelo = World.world.getMonstre(id)
                if (mobModelo == null) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Monster " + infos[1] + " no existe")
                    return
                }
                var mGrado = mobModelo.getGrade(grado.toInt())
                if (mGrado == null) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "MobGrade " + infos[1] + "-" + infos[2] + " no existe")
                    return
                }
                if (mobModelo!!.modifyStats(grado, stats)) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "El monstruo ID " + mobModelo.getId() + "  g: " + grado + " lvl: " + mobModelo.getGrade(grado.toInt())!!.getLevel() + " modificado con las stats " + stats)
                }
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Ha aparecido una excepción en el comando : " + e.message)
        }
        else if(command.equals("ADD_GRUPO_MOB_SQL", ignoreCase = true))
        {
            var sql = true
            try {
                var condUnirse = ""
                var condInicio = ""
                var grupoData = ""
                var segundosRespawn = 0
                var tipoGrupoMob = 0
                try {
                    grupoData = infos[1]
                    tipoGrupoMob = (infos[2]).toInt()
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos incorrectos")
                    return
                }

                if (grupoData.isEmpty()) {
                    return
                }
                try {
                    condInicio = infos[3].replace("menor", "<")
                    condInicio = condInicio.replace("mayor", ">")
                    condInicio = condInicio.replace("igual", "=")
                    condInicio = condInicio.replace("diferente", "!")
                } catch (ignored: Exception) {
                }

                try {
                    condUnirse = infos[4].replace("menor", "<")
                    condUnirse = condUnirse.replace("mayor", ">")
                    condUnirse = condUnirse.replace("igual", "=")
                    condUnirse = condUnirse.replace("diferente", "!")
                } catch (ignored: Exception) {
                }

                try {
                    segundosRespawn = (infos[5]).toInt()
                } catch (ignored: Exception) {
                }

                var tipoGrupo = Constant.getTipoGrupoMob(tipoGrupoMob)
                if (tipoGrupo == Monster.TipoGrupo.NORMAL) {
                    tipoGrupo = Monster.TipoGrupo.FIJO
                }
                var grupoMob = getPlayer().getCurMap().addStaticGroups(getPlayer().getCurCell()!!.getId(), grupoData, true)
                var mapinfos = getPlayer().getCurMap().getId().toString() + ";" + getPlayer().getCurCell()!!.getId()
                World.world.addGroupFix(mapinfos, grupoData, segundosRespawn)
                /*grupoMob.condUnirsePelea = condUnirse*/
                //grupoMob.setCondition(java.lang.String.valueOf(segundosRespawn))
                if (sql) {
                    Database.getDynamics().mapData.replaceMobFix((getPlayer().getCurMap().getId()).toInt(), getPlayer().getCurCell()!!.getId(), grupoData, segundosRespawn)
                }
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "El grupo de monstruos ha aparecido.")
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido una excepción en el comando")
        }
        } else if(command.equals("INFO_DROP_MOB_OBJETO", ignoreCase = true))
            try {
                var mobID = 0
                var objModID = 0
                try {
                    mobID = (infos[1]).toInt()
                    objModID = (infos[2]).toInt()
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Error argumentos")
                    return
                }

                var mobModelo = World.world.getMonstre(mobID)
                var objModelo = World.world.getObjTemplate(objModID)
                if (mobModelo == null || objModelo == null) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Item o Monstruo null")
                    return
                }
                for (drop in mobModelo.getDrops()) {
                    if (drop.getObjectId() == objModID) {
                        SocketManager.send(getPlayer(), "Ñd" + drop.getCeil() + ";" + drop.getLocalPercent() * 1000 + ";" + drop.getAction())
                    }
                }
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido una excepción")
        } else if(command.equals("BORRAR_DROP", ignoreCase = true))
            try {
                var mobID = 0
                var objModID = 0
                try {
                    mobID = (infos[1]).toInt()
                    objModID = (infos[2]).toInt()
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Error argumentos")
                    return
                }

                var mobModelo = World.world.getMonstre(mobID)
                var objModelo = World.world.getObjTemplate(objModID)
                if (mobModelo == null || objModelo == null) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Item o Monstruo null")
                    return
                }
                mobModelo.deleteDrop(objModID)
                Database.getDynamics().dropData.deleteDrop(objModID, mobID)
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "El objeto " + objModelo.getName() + " eliminado del drop del monstruo " + mobModelo.getId())
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido una excepción")
        } else if(command.equals("ADD_DROP", ignoreCase = true))
            try {
                var mobID = 0
                var objModID = 0
                var prospecc = 0
                var cdtString = "-1"
                var porcentaje = 0f
                var max = -1
                try {
                    mobID = (infos[1]).toInt()
                    objModID = (infos[2]).toInt()
                    prospecc = (infos[3]).toInt()
                    porcentaje = (infos[4]).toFloat()
                    cdtString = infos[5]
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Error argumentos")
                    return
                }

                var mobModelo = World.world.getMonstre(mobID)
                var objModelo = World.world.getObjTemplate(objModID)
                if (mobModelo == null || objModelo == null) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Objeto o monstruo null")
                    return
                }

                if (cdtString != null && cdtString.endsWith(":")) {
                    cdtString = cdtString.substring(0, cdtString.length - 1)
                }

                // Si el resultado es vacío o nulo después de la concaténation, devolver "-1"
                if (cdtString == null || cdtString.isEmpty()) {
                    cdtString = "-1"
                }
                var action =-1
                var condition: String? = null
                if (!cdtString.equals("-1") && !cdtString.equals("1")
                        && cdtString.contains(":")) {
                    condition = java.util.regex.Pattern.compile(":").split(cdtString)[1]
                    action = (java.util.regex.Pattern.compile(":").split(cdtString)[0]).toInt()
                }

                var percentage: ArrayList<Double> = ArrayList()
                percentage.add(porcentaje.toDouble())
                percentage.add(porcentaje.toDouble())
                percentage.add(porcentaje.toDouble())
                percentage.add(porcentaje.toDouble())
                percentage.add(porcentaje.toDouble())
                mobModelo.addDrop(World.Drop(objModID, percentage, prospecc,action,-1,condition,false,false,false))
                Database.getDynamics().dropData.insertDrop(mobID, objModID, prospecc.toInt(), (porcentaje).toDouble(), cdtString, objModelo.getName(), uncheckedCast(mobModelo.getName()))
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Añadido el drop al monstruo "+ mobModelo.getName() +" (" + mobModelo.getId() + ") del objeto " + objModelo.getName() + " (" + objModelo.getId() + ") Seuil: " + prospecc + ", " + porcentaje + "%, Action: " + cdtString)
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido un error")
        } else if(command.equals("ADD_TRIGGER", ignoreCase = true))
            try {
                var accionID = 0
                var args = ""
                var condicion = ""
                try {
                    accionID = (infos[1]).toInt()
                    args = infos[2]
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos incorrectos")
                    return
                }

                if (accionID <= -3) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "ActionID incorrecto")
                    return
                }
                var celda = getPlayer().getCurCell()
                var mapa: GameMap? = null
                var mapcell = java.util.regex.Pattern.compile(",").split(infos[3])
                try {
                    if (infos.size > 3) {
                        mapa = World.world.getMap((mapcell[0]).toShort())
                        celda = World.world.getMap((mapcell[0]).toShort())!!.getCase((mapcell[1]).toInt())
                    }
                } catch (E: Exception) {
                    mapa = getPlayer().getCurMap()
                    celda = getPlayer().getCurCell()
                }

                try {
                    if (infos.size > 4) {
                        condicion = infos[4]
                    }
                } catch (ignored: Exception) {
                }

                if (Database!!.getDynamics().scriptedCellData.update((mapa!!.getId()).toInt(), (celda!!.getId()).toInt(), accionID, 1, args, condicion)) {
                    if ((mapa.getId()).toInt() == getPlayer().getCurCell()!!.getId()) {
                        SocketManager.send(getPlayer(), "GDZ|+" + celda!!.getId() + ";0;11") // color
                        // azul
                    }
                    celda!!.addOnCellStopAction(accionID, args, condicion, mapa)!!
                    SocketManager.send(getPlayer(), "El mapa: " + mapa!!.getId() + ", casilla: " + celda.getId() + ", ha adquirido la acción : " + accionID + ", args: " + args + ", y la condición (4.º arg): " + condicion)
                } else {
                    SocketManager.send(getPlayer(), "El trigger no ha podido recibir la acción")
                }
            } catch (e: Exception) {
                SocketManager.send(getPlayer(), "Se ha producido una excepción")
        } else if(command.equals("HIDE_POSITIONS", ignoreCase = true))
        {
            getPlayer().getCurMap().panelPosiciones(getPlayer(), false)
        } else if(command.equals("SHOW_FIGHTPOS", ignoreCase = true))
        {
            getPlayer().getCurMap().panelPosiciones(getPlayer(), true)
        } else if (command.equals("INFO_NPC", ignoreCase = true))
            try {
                var npcMod = World.world.getNPCTemplate((infos[1]).toInt())
                if (npcMod == null) {
                    SocketManager.ENVIAR_M145_MENSAJE_PANEL_INFORMACION(getPlayer(), "NPC NO EXISTE")
                } else {
                    SocketManager.send(getPlayer(), "bp" + npcMod.sex + "," + npcMod.scaleX + "," + npcMod.scaleY + "," + npcMod.gfxId + "," + npcMod.color1 + "," + npcMod.color2 + "," + npcMod.color3 + "," + npcMod.accessories)
                }
            } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos incompletos")
        } else if(command.equals("STATS_DEFECTO_MOB", ignoreCase = true))
            try {
                var id = 0
                try {
                    id = (infos[1]).toInt()
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos incorrectos")
                    return
                }

                var mobModelo = World.world.getMonstre(id)
                if (mobModelo == null) {
                    SocketManager.GAME_SEND_BN(getPlayer())
                    return
                }
                SocketManager.ENVIAR_NJ_STATS_DEFECTO_MOB(getPlayer(), mobModelo.strStatsTodosMobs())
            } catch (e: Exception) {
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido una excepción")
        }
        else if(command.equals("TEST_STATS_ON_MOB", ignoreCase = true))
            try {
                var id = 0
                try {
                    id = (infos[1]).toInt()
                } catch (e: Exception) {
                    SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Argumentos incorrectos")
                    return
                }

                var mobModelo = World.world.getMonstre(id)
                if (mobModelo == null) {
                    SocketManager.GAME_SEND_BN(getPlayer())
                    return
                }
                SocketManager.ENVIAR_NJ_STATS_DEFECTO_MOB(getPlayer(), mobModelo.strStatsTodosMobs())
            } catch (e: Exception) {
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido una excepción")
        } else if(command.equals("DEL_FIGHT_POS", ignoreCase = true))
        {
            var celdaID = -1
            try {
                celdaID = infos[1].toShort().toInt()
            } catch (ignored: Exception) {
        }

            if (getPlayer().getCurMap().getCase(celdaID) == null) {
                celdaID = getPlayer().getCurCell()!!.getId()
            }
            // if (mapa.getCercado() != null) {
            // mapa.getCercado().getCeldasObj().remove((celdaI as Object)D)
            // }
            SocketManager.send(getPlayer(), "GDZ|-"+ celdaID +";0;4|-"+ celdaID +";0;11|-"+ celdaID +";0;5")
            getPlayer().getCurMap().deleteFightCell(celdaID)
            if (Database.getDynamics().mapData.updateFightCells(getPlayer().getCurMap())) {
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "¡Se ha producido un error al guardar en la BDD!")
            }
        } else if(command.equals("HIDE_TRIGGERS", ignoreCase = true))
        {
            getPlayer().getCurMap().panelTriggers(getPlayer(), false)
        } else if(command.equals("SHOW_TRIGGERS", ignoreCase = true))
        {
            getPlayer().getCurMap().panelTriggers(getPlayer(), true)
        } else if(command.equals("DEL_TRIGGER", ignoreCase = true))
        try{
            var celdaID = -1
            try {
                celdaID = (infos[1]).toInt()
            }
            catch (ignored: Exception) {
            }

            var celda = getPlayer().getCurMap().getCase(celdaID)
            if (celda == null) {
                celda = getPlayer().getCurCell()
            }
            SocketManager.send(getPlayer(), "GDZ|-"+ celdaID +";0;11")
            celda!!.deleteOnCellStopAction(0)
            var exito = Database.getDynamics().scriptedCellData.delete(getPlayer().getCurMap().getId().toInt(), celdaID)
            if (exito) {
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "El trigger de la casilla "+ celdaID +" ha sido eliminado")
            } else {
                SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "El Trigger no ha podido ser retirado")
            }
        } catch (e: Exception) {
            SocketManager.GAME_SEND_MESSAGE_CONSOLE(getPlayer(), "Se ha producido una excepción")
        } else
        {
            this.sendMessage("¡Comando inválido!")
        }
    }

    fun getIdFromCommandString(command: String): Int {
        var commandID = -1
        for (command1 in Command.commands) {
            for (commandString in command1.getnamesString()) {
                if(command.equals((commandString), ignoreCase = true))
                    return command1.id
            }
        }
        return commandID
    }

    fun command2(command: String, infos: Array<String>, msg: String) { //TODO : ACABAR (en patios pero es long y chiant)
        var infos = infos
        var idCommand = getIdFromCommandString(command)
        if(idCommand ==-1){
            this.getPlayer().sendMessage("El comando '"+command+"' no ha sido encontrado")
            return
        }

        when (idCommand){
            1 -> {
            {
            }
                var cmd = if (infos.size == 2) infos[1] else ""
                if (cmd.equals("", ignoreCase = true)) {
                    this.sendMessage("\nActualmente tienes el grupo GM " + this.getPlayer().getGroupe()?.name + ".\nComandos disponibles :\n")
                    for (commande in this.getPlayer().getGroupe()?.getCommands() ?: return) {
                        var args = if ((commande!!.getArguments()[1] != null && !commande.getArguments()[1]!!.equals("", ignoreCase = true))) (" + " + commande.getArguments()[1]) else ("")
                        var desc = if ((commande!!.getArguments()[2] != null && !commande.getArguments()[2]!!.equals("", ignoreCase = true))) (commande.getArguments()[2]) else ("")
                        this.sendMessage("<u>" + commande!!.getArguments()[0] + args + "</u> - " + desc)
                    }
                } else {
                    this.sendMessage("\nActualmente tienes el grupo GM " + this.getPlayer().getGroupe()?.name + ".\nComandos buscados :\n")
                    for (commande in this.getPlayer().getGroupe()?.getCommands() ?: return) {
                        if (commande!!.getArguments()[0].contains(cmd.uppercase())) {
                            var args = if ((commande!!.getArguments()[1] != null && !commande.getArguments()[1]!!.equals("", ignoreCase = true))) (" + " + commande.getArguments()[1]) else ("")
                            var desc = if ((commande!!.getArguments()[2] != null && !commande.getArguments()[2]!!.equals("", ignoreCase = true))) (commande.getArguments()[2]) else ("")
                            this.sendMessage("<u>" + commande!!.getArguments()[0] + args + "</u> - " + desc)
                        }
                    }
                }
            }
            2 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                if (infos.size > 1) {//Si se especifica un nombre de personaje
                    try {
                        perso = World.world.getPlayerByName(infos[1])
                    } catch (e: Exception) {
                        // ok
                    }
                    if (perso == null) {
                        this.sendMessage("El personaje no ha sido encontrado")
                        return
                    }
                }
                if (perso!!.getGameClient() != null)
                    perso!!.getGameClient().kick()
                perso!!.setOnline(false)
                perso!!.resetVars()
                Database.getStatics().playerData.update(perso!!)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso!!.getCurMap(), perso!!.getId().toLong())
                World.world.unloadPerso(perso!!)
                Database.getStatics().playerData.load(perso!!.getId())
                World.world.ReassignAccountToChar(perso!!.getAccount())
                var str = "El jugador " + perso!!.getName() + " ha sido reiniciado (variables restablecidas)."
                this.sendMessage(str)
            }
            3 -> {
            {
            }
                infos = java.util.regex.Pattern.compile(" ").split(msg,  2)
                var prefix = "<b><a href='asfunction:onHref,ShowPlayerPopupMenu," + this.getPlayer().getName() + "'>[" + this.getPlayer().getGroupe()?.name + "] " + this.getPlayer().getName() + "</a></b>"
                if(infos.size > 1) {
                    var suffix = infos[1]
                    if (suffix.contains("<") && (!suffix.contains(">") || !suffix.contains("</"))) // Se no hay baliza fermante
                        suffix = suffix.replace("<", "").replace(">", "")
                    if (suffix.contains("<") && suffix.contains(">") && !suffix.contains("</")) // Se no hay baliza fermante
                        suffix = suffix.replace("<", "").replace(">", "")
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("116;" + prefix + "~" + suffix)
                }
            }
            4 -> {
            {
            }
                var uptime = System.currentTimeMillis() - Config.INSTANCE.startTime
                var day = ((uptime).toInt() / (1000 * 3600 * 24))
                uptime %= (1000 * 3600 * 24)
                var hour = ((uptime).toInt() / (1000 * 3600))
                uptime %= (1000 * 3600)
                var min = ((uptime).toInt() / (1000 * 60))
                uptime %= (1000 * 60)
                var sec = ((uptime).toInt() / (1000))
                var message = "\n**Global informations system of the Demonis emulator :**\n\nUptime : " + day + "j " + hour + "h " + min + "m " + sec + "s.\n"
                message += "Online players         : " + GameServer.getClients().size + "\n"
                message += "Unique online players  : " + GameServer.getPlayersNumberByIp() + "\n"
                message += "Online clients         : " + GameServer.getClients().size + "\n"
                var mb = 1024 * 1024
                var instance = Runtime.getRuntime()
                message += "\n<u>Heap utilization statistics :</u>"
                message += "\nTotal Memory : " + instance.totalMemory() / mb + " Mo."
                message += "\nFree Memory  : " + instance.freeMemory() / mb + " Mo."
                message += "\nUsed Memory  : " + (instance.totalMemory() - instance.freeMemory()) / mb + " Mo."
                message += "\nMax Memory   : " + instance.maxMemory() / mb + " Mo."
                message += "\n\n<u>Available processor :</u> " + instance.availableProcessors()
                var list = Thread.getAllStackTraces().keys
                var news = 0
                var running = 0
                var blocked = 0
                var waiting = 0
                var sleeping = 0
                var terminated = 0
                for (thread in list) {
                    when (thread.getState()) {
                        Thread.State.NEW -> news++
                        Thread.State.RUNNABLE -> running++
                        Thread.State.BLOCKED -> blocked++
                        Thread.State.WAITING -> waiting++
                        Thread.State.TIMED_WAITING -> sleeping++
                        Thread.State.TERMINATED -> news++
                    }
                }

                message +="\n\n<u>Informations of " + list.size + " threads :</u> "
                message += "\nNEW           : " + news
                message += "\nRUNNABLE      : " + running
                message += "\nBLOCKED       : " + blocked
                message += "\nWAITING       : " + waiting
                message += "\nTIMED_WAITING : " + sleeping
                message += "\nTERMINATED    : " + terminated
                this.sendMessage(message + "\n")
                if(infos.size > 1) {
                    message = "List of all threads :\n"
                    for (thread in list)
                        message += "- " + thread.id + "-> "+ thread.priority + " -> " + thread.name + " -> " + thread.getState().name.uppercase() + "" + (if (thread.isDaemon()) " (Daemon)" else "") + " ressources " + thread.getContextClassLoader() + ".\n"
                    this.sendMessage(message)
                }
            }
            5 -> {
            {
            }
                if (this.getPlayer().getFight() == null) {
                    this.sendMessage("Debes estar en un combate.")
                    return
                }
                this.getPlayer().getFight().startFight()
                this.sendMessage("El combate ha comenzado.")
            }
            6 -> {
            {
            }
                var P = World.world.getPlayerByName(infos[1])
                if (P == null) {
                    var str = "El personaje de destino no existe."
                    this.sendMessage(str)
                    return
                }
                var mapID = P.getCurMap().getId()
                var cellID = P.getCurCell()!!.getId()
                var perso: Player? = this.getPlayer()
                if (infos.size > 2)//Si se especifica un nombre de personaje
                {
                    perso = World.world.getPlayerByName(infos[2])
                    if (perso == null) {
                        var str = "El personaje a teletransportar no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                    if (perso.getFight() != null) {
                        var str = "El objetivo a teletransportar está en combate."
                        this.sendMessage(str)
                        return
                    }
                }
                perso!!.teleport(mapID, cellID)
                var str = "El jugador " + perso!!.getName() + " ha sido teletransportado a " + P.getName() + "."
                this.sendMessage(str)
            }
            7 -> {
            {
            }
                var mapID: Short = -1
                var cellID = -1
                try {
                    mapID = infos[1].toShort()
                    cellID = (infos[2]).toInt()
                } catch (e: Exception) {} // Malos int entré

                try {
                    if(cellID <= -1)
                    {
                        cellID = World.world.getMap(mapID)!!.getRandomFreeCellId()
                    }
                    if (mapID.toInt() == -1 || cellID == -1 || World.world.getMap(mapID) == null) {
                        var str = ""
                        if (mapID.toInt() == -1 || World.world.getMap(mapID) == null)
                            str = "MapID inválido."
                        else
                            str = "cellID inválido."
                        this.sendMessage(str)
                        return
                    }
                    if (World.world.getMap(mapID)!!.getCase(cellID) == null) {
                        var str = "cellID inválido."
                        this.sendMessage(str)
                        return
                    }
                } catch (e: Exception) {}

                var perso: Player? = this.getPlayer()
                try {
                    if (infos.size > 3)//Si se especifica un nombre de personaje
                    {
                        perso = World.world.getPlayerByName(infos[3])
                        if (perso == null || perso.getFight() != null) {
                            var str = "El personaje no ha sido encontrado o está en combate"
                            this.sendMessage(str)
                            return
                        }
                        if(!perso.isOnline()) {
                            perso.setCurMap(World.world.getMap(mapID)!!)
                            perso.setCurCell(World.world.getMap(mapID)!!.getCase(cellID))
                        }
                    }
                } catch (e: Exception) {}
                try {
                    perso!!.teleport(mapID, cellID)
                    var str = "El jugador " + perso!!.getName() + " ha sido teletransportado."
                    this.sendMessage(str)
                } catch (e: Exception) {
                    log.info("Bug teleport :" + e.message)
                }
            }
            8 -> {
            {
            }
                var P = World.world.getPlayerByName(infos[1])
                if (P == null || P.getFight() == null) {
                    this.sendMessage("El personaje no ha sido encontrado o no está en combate.")
                    return
                }
                SocketManager.GAME_SEND_GV_PACKET(P)
                if (P.getFight() != null) {
                    P.getFight().leftFight(P, null)
                    P.setFight(uncheckedCast<Fight>(null))
                }
                SocketManager.GAME_SEND_GV_PACKET(P)
                this.sendMessage("El personaje " + P.getName() + " ha sido expulsado de su combate.")
            }
            9 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                if (infos.size > 1)//Si se especifica un nombre de personaje
                {
                    perso = World.world.getPlayerByName(infos[1])
                    if (perso == null) {
                        var str = "El personaje no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                    if (perso.getFight() != null) {
                        var str = "El objetivo está en combate."
                        this.sendMessage(str)
                        return
                    }
                } else {
                    return
                }
                perso.warpToSavePos()
                var str = "El jugador " + perso.getName() + " ha sido teletransportado a su punto de guardado."
                this.sendMessage(str)
            }
            10 -> {
            {
            }
                var mess = "\n<u>Lista de jugadores en línea :</u>"
                this.sendMessage(mess)
                var i = 0
                for (player in World.world.getOnlinePlayers()) {
                    if (i == 30)
                        break
                    if (player == null)
                        continue
                    i++
                    mess = player.getName() + " (" + player.getId() + ") "
                    mess += returnClasse(player.getClasse())
                    mess += " "
                    mess += (if (player.getSexe() == 0) "M" else "F") + " "
                    mess += player.getLevel().toString() + " "
                    mess += player.getCurMap().getId().toString() + "(" + player.getCurMap().getX() + "/" + player.getCurMap().getY() + ") "
                    mess += if (player.getFight() == null) "" else "Combate "
                    mess += player.getAccount().currentIp
                    this.sendMessage(mess)
                }

                if (GameServer.getClients().size - 30 > 0) {
                    mess = "Y " + (GameServer.getClients().size - 30) + " personajes más"
                    this.sendMessage(mess)
                }
                mess = "\n"
                this.sendMessage(mess)
            }
            11 -> {
            {
            }
                var mess = "\n<u>Lista de jugadores en línea :</u>"
                this.sendMessage(mess)
                for (client in GameServer.getClients()) {
                    var player = client.getPlayer()
                    if (player == null)
                        continue
                    mess = player.getName() + " (" + player.getId() + ") "
                    mess += returnClasse(player.getClasse())
                    mess += " "
                    mess += (if (player.getSexe() == 0) "M" else "F") + " "
                    mess += player.getLevel().toString() + " "
                    mess += player.getCurMap().getId().toString() + "(" + player.getCurMap().getX() + "/" + player.getCurMap().getY() + ") "
                    mess += if (player.getFight() == null) "" else "Combate "
                    mess += player.getAccount().currentIp
                    this.sendMessage(mess)
                }
                mess = "\n"
                this.sendMessage(mess)
            }
            12 -> {
            {
            }
                var player: Player? = null
                var name: String? = null
                var time: Short = 0
                try {
                    name = infos[1]
                    if(name.equals("*")) {
                        CommandPlayer.canalMute = !CommandPlayer.canalMute
                        this.sendSuccessMessage("El canal principal ha sido " + (if (CommandPlayer.canalMute) "closed." else "opened."))
                        return
                    }

                    time = (infos[2]).toShort()
                } catch (e: Exception) {
                    this.sendErrorMessage("¡El nombre/tiempo introducido no es válido! (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                    return
                }

                player = World.world.getPlayerByName(name)
                if (player == null || time <= 0) {
                    this.sendErrorMessage("El jugador no fue encontrado|el tiempo es negativo. (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                    return
                }

                if (player.getAccount() == null) {
                    this.sendErrorMessage("No se ha encontrado la cuenta del jugador, verifica el nombre.")
                    return
                }

                player.getAccount().mute(time, this.getPlayer().getName())
                this.sendSuccessMessage("Has silenciado al jugador " + player.getName() + " durante " + time + " minuto(s) efectivos para todos los jugadores de esta cuenta !")
                if (!player.isOnline())
                    this.sendErrorMessage("El jugador no está conectado, ¿seguro que es el jugador correcto?")
            }
            13 -> {
            {
            }
                var player: Player? = null
                var name: String? = null
                try {
                    name = infos[1]
                } catch (e: Exception) {
                    this.sendErrorMessage("¡El nombre/tiempo introducido no es válido! (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                    return
                }

                player = World.world.getPlayerByName(name)
                if (player == null) {
                    this.sendErrorMessage("El jugador no fue encontrado|el tiempo es negativo. (tiempo máx : " + Short.MAX_VALUE + " in minutes)")
                    return
                }

                if (player.getAccount() == null) {
                    this.sendErrorMessage("No se ha encontrado la cuenta del jugador, verifica el nombre.")
                    return
                }

                player.getAccount().unMute()
                this.sendSuccessMessage("Has quitado el silencio al jugador " + player.getName() + " efectivo para todos los jugadores de esta cuenta.")
                if (!player.isOnline())
                    this.sendErrorMessage("El jugador no está conectado, ¿seguro que es el jugador correcto?")
            }
            14 -> {
            {
            }
                var mapID: Short = 666
                var cellID = ((getCellJail()).toShort()).toInt()
                if (((mapID).toInt()).toInt() == -1 || cellID == -1 || World.world.getMap(mapID.toShort()) == null) {
                    var str = "MapID o cellID inválido."
                    if (cellID == -1)
                        str = "cellID inválido."
                    else
                        str = "MapID inválido."
                    this.sendMessage(str)
                    return
                }
                if (World.world.getMap(mapID)!!.getCase(cellID) == null) {
                    var str = "cellID inválido."
                    this.sendMessage(str)
                    return
                }
                try {
                    if (infos.size > 1)//Si se especifica un nombre de personaje
                    {
                        var perso = World.world.getPlayerByName(infos[1])
                        if (perso!!.getGroupe() != null) {
                            var str = "Está prohibido encarcelar a un personaje con derechos."
                            this.sendMessage(str)
                            return
                        }
                        if (perso == null || perso.getFight() != null) {
                            var str = "El personaje no ha sido encontrado o está en combate."
                            this.sendMessage(str)
                            return
                        }
                        if (perso.isOnline())
                            perso.teleport(mapID, cellID)
                        else
                            perso.teleportD(mapID, cellID)
                        var str = "El jugador " + perso.getName() + " ha sido teletransportado a la cárcel."
                        this.sendMessage(str)
                    }
                } catch (e: Exception) {
                    this.sendMessage("No encontrado.")
                    // ok
                    return
                }
            }
            15 -> {
            {
            }
                var perso = World.world.getPlayerByName(infos[1])
                if (perso == null || perso.getFight() != null) {
                    var str = "El personaje no ha sido encontrado o está en combate."
                    this.sendMessage(str)
                    return
                }
                if (infos.size > 1 && perso.isInPrison())//Si se especifica un nombre de personaje
                {
                    perso.warpToSavePos()
                    var str = "El jugador " + perso.getName() + " ha sido teletransportado a su punto de guardado."
                    this.sendMessage(str)
                    return
                }
            }
            16 -> {
            {
            }
                if (this.getPlayer().getCurMap() == null) {
                    return
                }

                this.getPlayer().getCurMap().mute()
                var mess = ""
                if (this.getPlayer().getCurMap().isMute()) {
                    mess = "Acabas de mutear el MAPA."
                }
                else {
                    mess = "Acabas de desmutear el MAPA."
                }
                this.sendMessage(mess)
            }
            17 -> {
            {
            }
                /*
            1 : Tu es quedado demasiado longtemps inactivo.
            2 : Tu personaje a alcanza el nivel máximo autorizado
            3 : Para de razones de mantenimiento, el servidor va a ser cortado de aquí algunos minutos.
            4 : Vuestro conexión a sido coupée para de razones de mantenimiento.
            5 : Retry connection (Sí o No)
            6 : El número de objetos para este inventario es ya alcanza.
            7 : Esta operación no es autorizada aquí.
            8 : Este objetn 'ya no es disponible.
             */

                var player: Player? = null
                var name: String? = null
                var reason = ""

                try {
                    name = infos[1]
                } catch (ignored: Exception) {
                    this.sendErrorMessage("¡Debes indicar el nombre del jugador!")
                    return
                }

                try {
                    reason = msg.substring(infos[0].length + infos[1].length + 1)
                } catch (ignored: Exception) {}

                player = World.world.getPlayerByName(name)
                if (player == null) {
                    this.sendErrorMessage("¡El nombre del jugador es inválido/inexistente!")
                    return
                }

                if (player.isOnline()) {
                    if (reason.isEmpty()) {
                        player.send("M018|" + this.getPlayer().getName() + ";")
                    } else {
                        player.send("M018|" + this.getPlayer().getName() + ";<br>" + reason)
                    }
                    player.getGameClient().kick()
                    this.sendSuccessMessage("El jugador ha sido expulsado correctamente.")
                } else {
                    this.sendErrorMessage("El jugador no está conectado, verifica el nombre.")
                }
            }
            18 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                perso = World.world.getPlayerByName(infos[1])
                if (perso == null) {
                    var mess = "El personaje no existe."
                    this.sendMessage(mess)
                    return
                }
                if (perso.getFight() != null) {
                    this.sendMessage("El personaje está en combate.")
                    return
                }
                if (perso.isOnline()) {
                    this.sendMessage("Has devuelto a la vida a " + perso.getName() + ".")
                    perso.setAlive()
                } else
                    this.sendMessage("El personaje no está conectado.")
            }
            19 -> {
            {
            }
                try {
                    var perso: Player? = this.getPlayer()
                    var name: String? = null
                    name = infos[2]
                    perso = World.world.getPlayerByName(name)
                    var jet = (infos[1]).toInt()
                    var EnergyTotal = perso!!.getEnergy() + jet
                    if (EnergyTotal > 10000)
                        EnergyTotal = 10000
                    perso!!.setEnergy(EnergyTotal)
                    SocketManager.GAME_SEND_STATS_PACKET(perso!!)
                    this.sendMessage("Has fijado la energía de " + perso!!.getName() + " a " + EnergyTotal + ".")
                } catch (e: Exception) {
                    this.sendMessage("Se ha producido un error al añadir energía")
                }
            }
            20 -> {
            {
            }
                var count = 0
                try {
                    count = (infos[1]).toInt()
                    if (count < 0)
                        count = 0
                    if (count > 100)
                        count = 100
                    var perso: Player? = this.getPlayer()
                    if (infos.size == 3)//Si el nombre del personaje es specifie
                    {
                        var name = infos[2]
                        perso = World.world.getPlayerByName(name)
                        if (perso == null)
                            perso = this.getPlayer()
                    }
                    var newPDV = perso!!.getMaxPdv() * count / 100
                    perso!!.setPdv(newPDV)
                    if (perso!!.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(perso!!)
                    var mess = "Has fijado el porcentaje de vitalidad de " + perso!!.getName() + " a " + count + "%."
                    this.sendMessage(mess)
                } catch (e: Exception) {
                    // ok
                    this.sendMessage("Valor incorrecto.")
                    return
                }
            }
            21 -> {
            {
            }
                var align = -1
                try {
                    align = ((infos[1]).toByte()).toInt()
                } catch (e: Exception) {
                    // ok
                }

                if (align < Constant.ALIGNEMENT_NEUTRE
                        || align > Constant.ALIGNEMENT_MERCENAIRE) {
                    var str = "Valor inválido."
                    this.sendMessage(str)
                    return
                }
                var perso: Player? = this.getPlayer()
                if (infos.size > 2)//Si se especifica un nombre de personaje
                {
                    perso = World.world.getPlayerByName(infos[2])
                    if (perso == null) {
                        var str = "El personaje no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                }
                perso!!.modifAlignement(align)
                var a = ""
                if (align == 0)
                    a = "neutre"
                else if (align == 1)
                    a = "bontarien"
                else if (align == 2)
                    a = "brakmarien"
                else if (align == 3)
                    a = "serianne"
                var str = "La alineación del jugador ha sido modificada a " + a + "."
                this.sendMessage(str)
            }
            22 -> {
            {
            }
                var honor = 0
                try {
                    honor = (infos[1]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                var perso: Player? = this.getPlayer()
                if (infos.size > 2)//Si se especifica un nombre de personaje
                {
                    perso = World.world.getPlayerByName(infos[2])
                    if (perso == null) {
                        var str = "El personaje no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                }
                var str = "Has añadido " + honor + " puntos de honor a " + perso!!.getName() + "."
                if ((perso!!.get_align()).toInt() != Constant.ALIGNEMENT_MERCENAIRE) {
                    str = "El jugador no es mercenario ... la acción ha sido anulada."
                    this.sendMessage(str)
                    return
                }
                perso!!.addHonor(honor)
                this.sendMessage(str)
            }
            23 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                try {
                    perso = World.world.getPlayerByName(infos[1])
                } catch (e: Exception) {
                    // ok
                }
                if (perso == null)
                    perso = this.getPlayer()
                perso.setDoAction(false)
                perso.setExchangeAction(null)
                this.sendMessage("La acción de oficio ha sido anulada.")
            }
            24 -> {
            {
            }
                var perso = World.world.getPlayerByName(infos[1])
                if (perso == null) {
                    var str = "El personaje a teletransportar no existe."
                    this.sendMessage(str)
                    return
                }
                if (perso.getFight() != null) {
                    var str = "El personaje a teletransportar está en combate."
                    this.sendMessage(str)
                    return
                }
                var P: Player? = this.getPlayer()
                if (infos.size > 2)//Si se especifica un nombre de personaje
                {
                    P = World.world.getPlayerByName(infos[2])
                    if (P == null) {
                        var str = "El personaje de destino no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                }
                if (P!!.isOnline()) {
                    var mapID = P.getCurMap().getId()
                    var cellID = P.getCurCell()!!.getId()
                    perso!!.teleport(mapID, cellID)
                    var str = "El jugador " + perso.getName() + " ha sido teletransportado a " + P.getName() + "."
                    this.sendMessage(str)
                } else {
                    var str = "El jugador " + P.getName() + " no está en línea."
                    this.sendMessage(str)
                }
            }
            25 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                var name: String? = null
                try {
                    name = infos[1]
                } catch (e: Exception) {
                    // ok
                }

                perso = World.world.getPlayerByName(name ?: "")
                if (perso == null) {
                    var mess = "El personaje no ha sido encontrado."
                    this.sendMessage(mess)
                    return
                }
                var mess = "==========\n" + "Lista de items en el personaje :\n"
                this.sendMessage(mess)
                for (entry in perso.getItems().entries) {
                    mess = "" + entry.value.getGuid() + " || " + entry.value.getTemplate().getName() + " || " + entry.value.getQuantity()
                    this.sendMessage(mess)
                }

                this.sendMessage("El personaje posee : " + perso.getKamas() + " kamas.\n")
                mess = "=========== "
                this.sendMessage(mess)
            }
            26 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                var name: String? = null
                try {
                    name = infos[1]
                } catch (e: Exception) {
                    // ok
                }

                perso = World.world.getPlayerByName(name ?: "")
                if (perso == null) {
                    var mess = "El personaje no ha sido encontrado."
                    this.sendMessage(mess)
                    return
                }
                var cBank = perso.getAccount()
                var mess = "==========\n" + "Lista de items en el banco :"
                this.sendMessage(mess)
                for (entry in cBank.bank) {
                    mess = "" + entry.getGuid() + " || " + entry.getTemplate().getName() + " || " + entry.getQuantity()
                    this.sendMessage(mess)
                }
                this.sendMessage("El personaje posee : " + cBank.bankKamas + " kamas en el banco.")
                mess = "=========== "
                this.sendMessage(mess)
            }
            27 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                var name: String? = null
                try {
                    name = infos[1]
                } catch (e: Exception) {
                    // ok
                }

                perso = World.world.getPlayerByName(name ?: "")
                if (perso == null) {
                    var mess = "El personaje no ha sido encontrado."
                    this.sendMessage(mess)
                    return
                }
                var mess = "==========\n" + "Lista de items en la Store :"
                this.sendMessage(mess)
                for (obj in perso.getStoreItems().entries) {
                    var entry = World.world.getGameObject(obj.key)
                    mess = "" + entry!!.getGuid() + " || " + entry!!.getTemplate().getName() + " || " + entry!!.getQuantity()
                    this.sendMessage(mess)
                }

                mess = "=========== "
                this.sendMessage(mess)
            }
            28 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                var name: String? = null
                try {
                    name = infos[1]
                } catch (e: Exception) {
                    // ok
                }

                perso = World.world.getPlayerByName(name ?: "")
                if (perso == null) {
                    var mess = "El personaje no ha sido encontrado."
                    this.sendMessage(mess)
                    return
                }
                var mess = "==========\n" + "Lista de items en la montura :"
                this.sendMessage(mess)
                if(perso.getMount() != null) {
                    for (entry in perso.getMount()!!.getObjects().entries) {
                        mess = "" + entry.value.getGuid() + " || " + entry.value.getTemplate().getName() + " || " + entry.value.getQuantity()
                        this.sendMessage(mess)
                    }
                }
                mess = "=========== "
                this.sendMessage(mess)
            }
            29 -> {
            {
            }
                var player = World.world.getPlayerByName(infos[1])
                var days = 0
                try {
                    days = ((infos[2]).toShort()).toInt()
                } catch (ignored: Exception) {
                    this.sendMessage("No has introducido un valor de días (duración del baneo); el valor por defecto es ilimitado.")
                }

                if (player == null) {
                    this.sendErrorMessage("No se ha encontrado al jugador, verifica el nombre.")
                    return
                }
                if (player.getAccount() == null)
                    Database.getStatics()!!.accountData.load(player.getAccID())
                if (player.getAccount() == null) {
                    this.sendErrorMessage("No se ha encontrado la cuenta del jugador, contacta con un supervisor.")
                    return
                }

                player.getAccount().banned = true
                Database.getStatics()!!.accountData.updateBannedTime(player.getAccount(), System.currentTimeMillis() + 86400000 * days)
                if (player.getFight() == null) {
                    if (player.getGameClient() != null)
                        player.getGameClient().kick()
                } else {
                    SocketManager.send(player, "Im1201;" + this.getPlayer().getName())
                }
                this.sendSuccessMessage("Has expulsado y baneado al jugador " + player.getName() + "(Acc: " + player.getAccount().name + ") for " + (if (days == 0) "unlimited" else days) + " day(s).")
            }
            30 -> {
            {
            }
                var i = -1
                try {
                    i = ((infos[1]).toShort()).toInt()
                } catch (e: Exception) {
                    // ok
                }

                if (i == 0) {
                    Main.INSTANCE.tradeAsBlocked = false
                    this.sendMessage("Los intercambios han sido desbloqueados.")
                } else if (i == 1) {
                    Main.INSTANCE.tradeAsBlocked = true
                    this.sendMessage("Todos los intercambios están bloqueados.")
                } else {
                    this.sendMessage("Sin información.")
                }
            }
            31 -> {
            {
            }
                GameServer.INSTANCE.kickAll(false)
                this.sendMessage("Todo el mundo ha sido expulsado salvo GM")
            }
            32 -> {
            {
            }
                var time = 30
                var OffOn = 0
                try {
                    OffOn = (infos[1]).toInt()
                    time = (infos[2]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                World.sendWebhookInformations(Config.INSTANCE.DISCORD_CHANNEL_INFO!!," Se ha programado un reinicio en "+time+ " minutos.",this.getPlayer() )
                if (OffOn == 1 && this.isTimerStart())// pide de demarer el reboot
                {
                    this.sendMessage("Ya hay un reinicio programado.")
                } else if (OffOn == 1 && !this.isTimerStart()) {
                    if (time <= 5) {
                        for (player in World.world.getOnlinePlayers()) {
                            player.sendServerMessage(Lang.get(player, 14))
                            player.send("M13")
                        }
                        Main.INSTANCE.fightAsBlocked = true
                    }
                    this.setTimer(createTimer(time))
                    this.getTimer()!!.start()
                    this.setTimerStart(true)
                    var timeMSG = "minutes"
                    if (time <= 1)
                        timeMSG = "minute"
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;" + time + " " + timeMSG)
                    this.sendMessage("Reinicio programado.")
                } else if (OffOn == 0 && this.isTimerStart()) {
                    this.getTimer()!!.stop()
                    this.setTimerStart(false)
                    for (player in World.world.getOnlinePlayers())
                        player.sendServerMessage(Lang.get(player, 15))
                    Main.INSTANCE.fightAsBlocked = false
                    this.sendMessage("Reinicio detenido.")
                } else if (OffOn == 0 && !this.isTimerStart()) {
                    this.sendMessage("No hay ningún reinicio en marcha.")
                }
            }
            33 -> {
            {
            }
                this.sendMessage("Lanzamiento del reinicio.")
                Main.INSTANCE.getRunnables().add { Main.INSTANCE.stop("Exit by administrator") }
            }
            34 -> {
            {
            }
                if(!Config.INSTANCE.isSaving) {
                    WorldSave.cast(1)
                    var mess = "¡Guardado lanzado!"
                    this.sendMessage(mess)
                }
            }
            35 -> {
            {
            }
                var i = -1
                try {
                    i = ((infos[1]).toShort()).toInt()
                } catch (e: Exception) {
                    // ok
                }
                if (i == 0) {
                    Main.INSTANCE.fightAsBlocked = false
                    for (player in World.world.getOnlinePlayers())
                        player.sendServerMessage(Lang.get(player, 15))
                    this.sendMessage("Los combates han sido desbloqueados.")
                } else if (i == 1) {
                    for (player in World.world.getOnlinePlayers())
                        player.sendServerMessage(Lang.get(player, 14))
                    this.sendMessage("Los combates han sido bloqueados.")
                } else {
                    this.sendMessage("Sin información.")
                }
            }
            37 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                if (infos.size > 2)//Si se especifica un nombre de personaje
                {
                    perso = World.world.getPlayerByName(infos[2])
                    if (perso == null) {
                        var str = "El personaje no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                }
                perso!!.setExchangeAction(ExchangeAction(ExchangeAction.FORGETTING_SPELL, 0))
                SocketManager.GAME_SEND_FORGETSPELL_INTERFACE('+', perso!!)
            }
            38 -> {
            {
            }
                this.getPlayer().getCurMap().refreshSpawns()
                this.sendMessage("Los spawns de monstruos del mapa han sido refrescados.")
            }
            39 -> {
            {
            }
                if (this.getPlayer().getFight() == null) {
                    this.sendMessage("El combate no existe.")
                    return
                }
                var i = -1
                try {
                    i = ((infos[1]).toShort()).toInt()
                } catch (e: Exception) {
                    // ok
                }

                if (i == 0) {
                    this.getPlayer().getFight().endFight(false)
                    this.sendMessage("¡El equipo de los jugadores muere!")
                } else if (i == 1) {
                    this.getPlayer().getFight().endFight(true)
                    this.sendMessage("¡El equipo de los monstruos muere!")
                } else {
                    this.sendMessage("Sin información.")
                }
            }
            41 -> {
            {
            }
                this.getPlayer().mpToTp = !this.getPlayer().mpToTp
                var mess = ""
                if (this.getPlayer().mpToTp)
                    mess = "Acabas de activar el MP to TP."
                else
                    mess = "Acabas de desactivar el MP to TP."
                this.sendMessage(mess)
            }
            42 -> {
            {
            }
                for (perso in World.world.getOnlinePlayers()) {
                    if (perso.thatMap == -1 || perso.getFight() != null)
                        continue
                    perso.teleport((perso.thatMap).toShort(), perso.thatCell)
                    perso.thatMap = -1
                    perso.thatCell = -1
                }
                this.sendMessage("Acabas de devolver a todos los jugadores a su antigua posición.")
            }
            43 -> {
            {
            }
                var P = World.world.getPlayerByName(infos[1])
                if (P == null) {
                    this.sendMessage("Personaje no encontrado.")
                    return
                }
                if (P.getAccount() == null)
                    Database.getStatics()!!.accountData.load(P.getAccID())
                if (P.getAccount() == null) {
                    this.sendMessage("El personaje no tiene cuenta.")
                    return
                }
                P.getAccount().banned = false
                Database.getStatics()!!.accountData.update(P.getAccount())
                this.sendMessage("Has desbaneado " + P.getName() + ".")
            }
            44 -> {
            {
            }
                var perso: Player? = null
                try {
                    perso = World.world.getPlayerByName(infos[1])
                } catch (e: Exception) {
                    // ok
                }
                if (perso == null) {
                    this.sendMessage("El nombre del personaje no es correcto.")
                    return
                }
                if (Database.getStatics()!!.banIpData.delete(perso.getAccount().currentIp)) {
                    var ip = perso.getAccount().currentIp
                    for (a in World.world.getAccounts()) {
                        if(a.lastIP.equals(ip)){
                            a.banned = false
                            Database.getStatics()!!.accountData.update(a)
                            this.sendMessage("La cuenta '"+a.name+"' ha sido desbaneado.")
                        }
                    }

                    perso.getAccount().banned = false
                    this.sendMessage("La IP '"+ip+"' ha sido desbaneada.")
                    return
                }
            }
            46 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                if (infos.size > 1)
                    perso = World.world.getPlayerByName(infos[1])
                if (perso == null) {
                    var mess = "El personaje no existe."
                    this.sendMessage(mess)
                    return
                }
                if(World.world.getPlayerByName(infos[2]) != null) {
                    var mess = "El personaje " + infos[2] + " ya existe."
                    this.sendMessage(mess)
                    return
                }
                var name = perso.getName()
                perso.setName(infos[2])
                Database.getStatics()!!.playerData.update(perso)
                SocketManager.GAME_SEND_STATS_PACKET(perso)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso.getCurMap(), perso.getId().toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(perso.getCurMap(), perso)
                this.sendMessage("Has renombrado " + name + " en " + perso.getName() + ".")
            }
            47 -> {
            {
            }
                var ancName = ""
                var newName = ""
                var idGuild = -1
                if (infos.size > 1)
                    ancName = infos[1]
                newName = infos[2]
                idGuild = World.world.getGuildByName(ancName)
                if (idGuild == -1) {
                    var mess = "El gremio no existe."
                    this.sendMessage(mess)
                    return
                }
                World.world.getGuild(idGuild).name = newName
                this.sendMessage("Has renombrado el gremio a " + newName + ".")
            }
            48 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                infos = java.util.regex.Pattern.compile(" ").split(msg,  3)
                var job = -1
                try {
                    job = (infos[1]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                try {
                    perso = World.world.getPlayerByName(infos[2])
                } catch (e: Exception) {
                    // ok
                }

                if (perso == null) {
                    this.sendMessage("El nombre del personaje es incorrecto.")
                    return
                }
                if (job < 1)
                    return
                var jobStats = perso.getMetierByID(job)
                if (jobStats == null)
                    return
                perso.unlearnJob(jobStats.id)
                SocketManager.GAME_SEND_STATS_PACKET(perso)
                Database.getStatics()!!.playerData.update(perso)
                SocketManager.GAME_SEND_MESSAGE(perso, "Acabas de desaprender un oficio, por favor reconéctate.")
                this.sendMessage("Has eliminado el oficio " + job + " en el personaje " + perso.getName() + ".")
            }
            49 -> {
            {
            }
                for (player in World.world.getOnlinePlayers()) {
                    player.setGfxId(ModernClassRegistry.getPlayerGfxId(player.getClasse(), player.getSexe()))
                }
                this.sendMessage("Todos los jugadores conectados tienen su apariencia original.")
            }
            50 -> {
            {
            }
                var morphID = -9
                try {
                    morphID = (infos[1]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                if (morphID == -9) {
                    var str = "MorphID inválido."
                    this.sendMessage(str)
                    return
                }
                var target: Player? = this.getPlayer()
                if (infos.size > 2)//Si se especifica un nombre de personaje
                {
                    target = World.world.getPlayerByName(infos[2])
                    if (target == null) {
                        var str = "El personaje no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                }
                if (morphID == -1) {
                    morphID = ModernClassRegistry.getPlayerGfxId(target!!.getClasse(), target!!.getSexe())
                    target!!.setGfxId(morphID)
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(target!!.getCurMap(), target!!.getId().toLong())
                    SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(target!!.getCurMap(), target)
                    var str = "El jugador " + target!!.getName() + " tiene su apariencia original."
                    this.sendMessage(str)
                } else {
                    target!!.setGfxId(morphID)
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(target!!.getCurMap(), target!!.getId().toLong())
                    SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(target!!.getCurMap(), target)
                    var str = "El jugador " + target!!.getName() + " ha sido transformado."
                    this.sendMessage(str)
                }
            }
            51 -> {
            {
            }
                var name = ""
                var perso: Player? = null
                try {
                    name = infos[1]
                } catch (e: Exception) {
                    // ok
                }

                if (name === "")
                    return

                perso = World.world.getPlayerByName(name)
                if (perso == null) {
                    var mess = "El personaje no existe."
                    this.sendMessage(mess)
                    return
                } else if (perso.getAccount().lastIP.equals("", ignoreCase = true)) {
                    var mess = "Ninguna IP."
                    this.sendMessage(mess)
                    return
                }
                var accounts = World.world.getAccountsByIp(perso.getAccount().lastIP)
                var mess = "Whois sobre el jugador : " + name + "\n"
                mess += "Última IP : " + perso.getAccount().lastIP + "\n"
                var i = 1
                for (entry in accounts.entries) {
                    var persos = ""
                    var a = entry.value
                    if (a == null)
                        continue
                    for (entry2 in a.players.entries) {
                        perso = entry2.value
                        if (perso != null) {
                            if (persos.equals("", ignoreCase = true))
                                persos += perso.getName() + (perso.getGroupe()?.let { ":" + it.name } ?: "")
                            else
                                persos += ", " + perso.getName() + (perso.getGroupe()?.let { ":" + it.name } ?: "")
                        }
                    }
                    if (!persos.equals("", ignoreCase = true)) {
                        mess += "[" + i + "] " + a.name!! + " - " + persos + (if ((a.isBanned())) " : baneada" else "") + "\n"
                        i++
                    }
                }
                this.sendMessage(mess)
            }
            52 -> {
            {
            }
                for (map in World.world.getMaps())
                    map.delAllDropItem()
                this.sendMessage("Todos los objetos de todos los mapas han sido eliminados.")
            }
            53 -> {
            {
            }
                this.getPlayer().getCurMap().delAllDropItem()
                this.sendMessage("Los objetos del mapa han sido eliminados.")
            }
            54 -> {
            {
            }
                var size = -1
                try {
                    size = (infos[1]).toInt()
                } catch (e: Exception) {
                    // ok
                }
                if (size == -1) {
                    var str = "Tamaño inválido."
                    this.sendMessage(str)
                    return
                }
                var perso: Player? = this.getPlayer()
                if (infos.size > 2)//Si se especifica un nombre de personaje
                {
                    perso = World.world.getPlayerByName(infos[2])
                    if (perso == null) {
                        var str = "El personaje no ha sido encontrado."
                        this.sendMessage(str)
                        return
                    }
                }
                perso!!.set_size(size)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso!!.getCurMap(), perso!!.getId().toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(perso!!.getCurMap(), perso)
                var str = "El tamaño del jugador " + perso!!.getName() + " ha sido modificado."
                this.sendMessage(str)
            }
            56 -> {
            {
            }
                var data = ""
                var i = World.world.getMapByPosInArray(this.getPlayer().getCurMap().getX(), this.getPlayer().getCurMap().getY())
                for (map in i)
                    data += map.getId().toString() + " | "
                this.sendMessage(data)
            }
            57 -> {
            {
            }
                if (this.getPlayer().walkFast)
                    this.sendMessage("La marcha instantánea ha sido desactivada.")
                else
                    this.sendMessage("La marcha instantánea ha sido activada.")
                this.getPlayer().walkFast = !this.getPlayer().walkFast
            }
            58 -> {
            {
            }
                var args = ""
                try {
                    args = infos[1]
                } catch (e: Exception) {
                    // ok
                }

                if (args.equals("")) {
                    var str = "Valor inválido."
                    this.sendMessage(str)
                    return
                }

                this.getPlayer().getCurCell()!!.addOnCellStopAction(0, args, "-1", uncheckedCast<GameMap>(null))
                var success = Database.getDynamics()!!.scriptedCellData.update(this.getPlayer().getCurMap().getId().toInt(), this.getPlayer().getCurCell()!!.getId(), 0, 1, args, "-1")
                var str = ""
                if (success)
                    str = "El trigger ha sido añadido."
                else
                    str = "El trigger no ha sido añadido."
                this.sendMessage(str)
            }
            59 -> {
            {
            }
                var cellID = -1
                try {
                    cellID = (infos[1]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                if (cellID == -1
                        || this.getPlayer().getCurMap().getCase(cellID) == null) {
                    var str = "CellID inválido."
                    this.sendMessage(str)
                    return
                }
                this.getPlayer().getCurMap().getCase(cellID)!!.clearOnCellAction()
                var success = Database.getDynamics()!!.scriptedCellData.delete(this.getPlayer().getCurMap().getId().toInt(), cellID)
                var str = ""
                if (success)
                    str = "El trigger ha sido retirado."
                else
                    str = "El trigger no ha sido retirado."
                this.sendMessage(str)
            }
            60 -> {
            {
            }
                this.getPlayer().thatMap = (this.getPlayer().getCurMap().getId()).toInt()
                this.getPlayer().thatCell = this.getPlayer().getCurCell()!!.getId()
                this.sendMessage("Has guardado el mapa " + this.getPlayer().thatMap + " y la casilla " + this.getPlayer().thatCell + ".")
            }
            61 -> {
            {
            }
                if (this.getPlayer().thatMap == -1
                        || this.getPlayer().thatCell == -1) {
                    this.sendMessage("Imposible añadir el trigger, usa el comando STRIGGER antes.")
                    return
                }
                World.world.getMap(this.getPlayer().thatMap.toShort())!!.getCase(this.getPlayer().thatCell)!!.addOnCellStopAction(0, this.getPlayer().getCurMap().getId().toString() + "," + this.getPlayer().getCurCell()!!.getId(), "-1", null)
                Database.getDynamics()!!.scriptedCellData.update(this.getPlayer().thatMap, this.getPlayer().thatCell, 0, 1, this.getPlayer().getCurMap().getId().toString() + "," + this.getPlayer().getCurCell()!!.getId(), "-1")
                this.getPlayer().thatMap = -1
                this.getPlayer().thatCell = -1
                this.sendMessage("Has aplicado el trigger.")
            }
            64 -> {
            {
            }
                var IP = ""
                try {
                    IP = infos[1]
                } catch (e: Exception) {
                    // ok
                }

                if (IP.equals("", ignoreCase = true)) {
                    this.sendMessage("Se necesita una IP.")
                    return
                }
                for (entry in World.world.getAccountsByIp(IP).entries) {
                    var a = entry.value
                    if (a == null)
                        continue
                    if (!a.lastIP.equals(IP, ignoreCase = true))
                        continue
                    a.banned = true
                    Database.getStatics()!!.accountData.update(a)
                    this.sendMessage("La cuenta " + a.name!! + " ha sido baneada.")
                    if (a.isOnline()) {
                        var gc = a.gameClient
                        if (gc == null)
                            continue
                        this.sendMessage("El jugador " + gc.player!!.getName() + " ha sido expulsado.")
                        gc.kick()
                    }
                }
                ExchangeClient.INSTANCE!!.send("SB" + IP)
                if (Database.getStatics()!!.banIpData.add(IP))
                    this.sendMessage("La IP " + IP + " ha sido baneada.")
            }
            66 -> {
            {
            }
                infos = java.util.regex.Pattern.compile(" ").split(msg,  2)
                var prefix = "<b>Server</b>"
                SocketManager.GAME_SEND_Im_PACKET_TO_ALL("116;" + prefix + "~" + infos[1])
                this.sendMessage("Has enviado un mensaje a todo el servidor.")
            }
            69 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                if (infos.size > 1) {
                    perso = World.world.getPlayerByName(infos[1])
                }
                if (perso == null) {
                    var mess = "El personaje no existe."
                    this.sendMessage(mess)
                    return
                }
                if (perso.getBlockMovement())
                    this.sendMessage("El jugador ya no está bloqueado.")
                else
                    this.sendMessage("El jugador está bloqueado.")
                perso.setBlockMovement(!perso.getBlockMovement())
            }
            70 -> {
            {
            }
                var i = -1
                try {
                    i = ((infos[1]).toShort()).toInt()
                } catch (e: Exception) {
                    // ok
                }
                if (i == 0) {
                    Main.INSTANCE.mapAsBlocked = false
                    this.sendMessage("Mapa desbloqueado.")
                } else if (i == 1) {
                    Main.INSTANCE.mapAsBlocked = true
                    this.sendMessage("Mapa bloqueado.")
                } else {
                    this.sendMessage("Sin información.")
                }
            }
            71 -> {
            {
            }
                World.world.reloadDrops()
                this.sendMessage("La recarga de los drops se ha efectuado.")
            }
            72 -> {
            {
            }
                World.world.reloadEndFightActions()
                this.sendMessage("La recarga de las EndFightActions se ha efectuado.")
            }
            73 -> {
            {
            }
                World.world.reloadHouses()
                this.sendMessage("La recarga de las casas se ha efectuado.")
            }
            74 -> {
            {
            }
                World.world.reloadTrunks()
                this.sendMessage("La recarga de los cofres se ha efectuado.")
            }
            75 -> {
            {
            }
                World.world.reloadObjectsActions()
                this.sendMessage("La recarga de las acciones se ha efectuado.")
            }
            76 -> {
            {
            }
                World.world.reloadMaps()
                this.sendMessage("La recarga de los mapas se ha efectuado.")
            }
            77 -> {
            {
            }
                var i = (infos[1]).toInt()
                World.world.reloadMountParks(i)
                this.sendMessage("La recarga del cercado " + i + " se ha efectuado.")
            }
            78 -> {
            {
            }
                try {
                    World.world.reloadNpcs()
                } catch (e: Exception) {
                    log.error("Error en command2", e)
                    this.sendMessage(uncheckedCast(e.message))
                }
                this.sendMessage("La recarga de los NPCs se ha efectuado.")
            }
            79 -> {
            {
            }
                World.world.reloadSpells()
                this.sendMessage("La recarga de los hechizos se ha efectuado.")
            }
            80 -> {
            {
            }
                World.world.reloadItems()
                this.sendMessage("La recarga de los objetos se ha efectuado.")
            }
            81 -> {
            {
            }
                World.world.reloadMonsters()
                this.sendMessage("La recarga de los monstruos se ha efectuado.")
            }
            83 -> {
            {
            }
                var mess = "==========\n" + "Lista de PNJs del Mapa :"
                this.sendMessage(mess)
                var map = this.getPlayer().getCurMap()
                for (entry in map.getNpcs().entries) {
                    mess = entry.key.toString() + " | " + entry.value.template.id + " | " + entry.value.cellId + " | " + (entry.value.template.getInitQuestionId(this.getPlayer().getCurMap().id.toInt())).toInt()
                    this.sendMessage(mess)
                }
                mess = "Lista de grupos de monstruos :"
                this.sendMessage(mess)
                for (entry in map.getMobGroups().entries) {
                    mess = entry.key.toString() + " | " + entry.value.getCellId() + " | " + entry.value.getAlignement() + " | " + entry.value.getMobs().size
                    this.sendMessage(mess)
                }
                mess = "=========== "
                this.sendMessage(mess)
            }
            85 -> {
            {
            }
                var id = 0
                try {
                    id = (infos[1]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                if (id == 0 || World.world.getNPCTemplate(id) == null) {
                    var str = "NpcID inválido."
                    this.sendMessage(str)
                    return
                }
                var npc = this.getPlayer().getCurMap().addNpc(id, this.getPlayer().getCurCell()!!.getId(), this.getPlayer().get_orientation())
                SocketManager.GAME_SEND_ADD_NPC_TO_MAP(this.getPlayer()!!.getCurMap(), npc!!)
                var str = "El PNJ ha sido añadido"
                if (this.getPlayer().get_orientation() == 0
                        || this.getPlayer().get_orientation() == 2
                        || this.getPlayer().get_orientation() == 4
                        || this.getPlayer().get_orientation() == 6)
                    str += " pero es invisible (orientación diagonal inválida)"
                str += "."
                if (Database.getDynamics()!!.npcData.addOnMap(this.getPlayer().getCurMap().getId().toInt(), id, this.getPlayer().getCurCell()!!.getId(), this.getPlayer().get_orientation(), false))
                    this.sendMessage(str)
                else
                    this.sendMessage("Error al guardar la posición.")
            }
            86 -> {
            {
            }
                var id = 0
                try {
                    id = (infos[1]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                var npc = this.getPlayer().getCurMap().getNpc(id)
                if (id == 0 || npc == null) {
                    var str = "Npc GUID inválido."
                    this.sendMessage(str)
                    return
                }
                var exC = npc.cellId
                //se el borra del mapa
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getPlayer().getCurMap(), id.toLong())
                this.getPlayer().getCurMap().removeNpcOrMobGroup(id)
                var str = "El PNJ ha sido eliminado."
                if (Database.getDynamics()!!.npcData.delete(this.getPlayer().getCurMap().getId().toInt(), exC))
                    this.sendMessage(str)
                else
                    this.sendMessage("Error al guardar la posición.")
            }
            91 -> {
            {
            }
                var npcGUID = 0
                var itmID = -1
                try {
                    npcGUID = (infos[1]).toInt()
                    itmID = (infos[2]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                var map = this.getPlayer().getCurMap()
                var npc = map.getNpc(npcGUID)
                var npcTemplate: NpcTemplate? = null
                if (npc == null)
                    npcTemplate = World.world.getNPCTemplate(npcGUID)
                else
                    npcTemplate = npc.template
                if (npcGUID == 0 || itmID == -1 || npcTemplate == null) {
                    var str = "NpcGUID o itemID inválido."
                    this.sendMessage(str)
                    return
                }
                var str = ""
                if (npcTemplate.removeItemVendor(itmID))
                    str = "El objeto ha sido retirado."
                else
                    str = "El objeto no ha sido retirado."
                this.sendMessage(str)
                Database.getDynamics()!!.npcTemplateData.update(npcTemplate)
            }
            92 -> {
            {
            }
                var npcGUID = 0
                var itmID = -1
                try {
                    npcGUID = (infos[1]).toInt()
                    itmID = (infos[2]).toInt()
                } catch (e: Exception) {
                    // ok
                }

                var map = this.getPlayer().getCurMap()
                var npc = map.getNpc(npcGUID)
                var npcTemplate: NpcTemplate? = null
                if (npc == null)
                    npcTemplate = World.world.getNPCTemplate(npcGUID)
                else
                    npcTemplate = npc.template
                var item = World.world.getObjTemplate(itmID)
                if (npcGUID == 0 || itmID == -1 || npcTemplate == null
                        || item == null) {
                    var str = "NpcGUID o itemID inválido."
                    this.sendMessage(str)
                    return
                }
                var str = ""
                if (npcTemplate.addItemVendor(item))
                    str = "El objeto ha sido añadido."
                else
                    str = "El objeto no ha sido añadido."
                this.sendMessage(str)
                Database.getDynamics()!!.npcTemplateData.update(npcTemplate)
            }
            93 -> {
            {
            }
                var perso: Player? = this.getPlayer()
                if (infos.size > 1)
                    perso = World.world.getPlayerByName(infos[1])
                if (perso == null) {
                    var mess = "El personaje no existe."
                    this.sendMessage(mess)
                    return
                }

                if(perso.getAccount().webAccount!=null) {

                    this.sendMessage(perso.getName() + " posee " + perso.getAccount()!!.webAccount!!.getPoints() + " puntos de tienda.")
                }
                else{
                    this.sendMessage(perso.getName() + " no posee puntos de tienda por no estar vinculado a su cuenta web")
                }
            }

            // CommandAdmin.java:6494-6509: estos `case` apilados comparten cuerpo con `default` ("Commande inutile")
            else -> {
            {
            }
                this.sendMessage("Comando inútil")
            }
        }
        return
    }
}

@Suppress("UNCHECKED_CAST")
private fun <T> uncheckedCast(v: Any?): T = v as T
