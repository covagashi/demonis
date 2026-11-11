package game.handler

import client.Player
import command.CommandAdmin
import command.CommandPlayer
import command.administration.AdminUser
import common.Formulas
import common.SocketManager
import game.GameClient
import game.GameClient.Companion.getDirectTeleportCandidates
import game.world.World
import java.util.*
import kernel.Constant
import kernel.Logging
import client.isInAreaNotSubscribe
import client.isInPrison
import client.teleport
import client.teleportWithFollowers
import client.getObjetByPos
import client.useSmiley

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class BasicsPackets(private val client: GameClient) {
    private var adminUser: AdminUser? = null
    private var player: Player? get() = client.player; set(v) { client.player = v }
    private var timeLastAlignMsg: Long = 0L
    private var timeLastChatMsg: Long = 0L
    private var timeLastIncarnamMsg: Long = 0L
    private var timeLastRecrutmentMsg: Long = 0L
    private var timeLastTradeMsg: Long = 0L

    /** Fin Cuenta Paquete **/
    /**
     * Basics Paquete *
     */
    fun parseBasicsPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                authorisedCommand(packet)
            }
            'D' -> {
                client.getDate()
            }
            'K' -> {
                client.send("BN")
            }
            'M' -> {
                tchat(packet)
            }
            // GameClient.java:2222-2223: `case 'R': break;` va aparte del 'W' (antes `'R', 'W'` hacía whois con "R...")
            'R' -> {}
            'W' -> {
                whoIs(packet)
            }
            'S' -> {
                this.player!!.useSmiley(packet.substring(2))
            }
            'Y' -> {
                chooseState(packet)
            }
            'a' -> {
                if (packet[2] == 'M')
                    goToMap(packet)
            }
        }
    }

    private fun authorisedCommand(packet: String) {
        if (this.adminUser == null) this.adminUser = CommandAdmin((this.player)!!)
        if (this.player!!.getGroupe() == null || client.getPlayer() == null) {
            //this.getAccount().getGameClient().kick()
            return
        }

        if (Logging.USE_LOG)
            Logging.getInstance().write("CommandAdmin", client.getAccount().currentIp + " : " + client.getAccount().name + " > " + client.getPlayer().getName() + " > " + packet.substring(2))
        this.adminUser!!.apply(packet)
    }

    private fun tchat(packet: String) {
        var packet = packet
        var msg: String? = null
        var lastMsg = ""
        val player = this.player ?: return
        if (player.getAccount() != null && player.isMuted()) {
            val remaining = (((client.getAccount().muteTime).toShort() - System.currentTimeMillis()) / 60000)
            player.send("Im117;" + client.getAccount().mutePseudo + "~" + remaining)
            return
        }

        if (player.getCurMap() != null) {
            if (player.getCurMap().isMute() && player.getGroupe() == null) {
                player.sendServerMessage("El mapa está silenciado actualmente.")
                return
            }
        }

        packet = packet.replace("<", "")
        packet = packet.replace(">", "")
        if (packet.length < 6)
            return

        when (packet[2]) {
            //casilla '?':// Unknow

            //    break
            '*' -> {
                if (System.currentTimeMillis() - timeLastChatMsg < 500) {
                    client.send("M10")
                    return
                }
                timeLastChatMsg = System.currentTimeMillis()
                if (!player.get_canaux().contains(packet[2] + ""))
                    return

                // Upstream 1.8.102 (GameClient.java:2287-2289): BM carries a separate optional item-link
                // field after the text. Do not pass its delimiter/data to the player command parser.
                msg = java.util.regex.Pattern.compile("\\|").split(packet,  3)[1]
                if (CommandPlayer.analyse(player, msg)) {
                    player.send("BN")
                    return
                }
                if (msg.equals(lastMsg)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "184")
                    return
                }
                if (player.isSpec() && player.getFight() != null) {
                    val team = player.getFight().getTeamId(player.getId())
                    if (team == -1)
                        return
                    SocketManager.GAME_SEND_cMK_PACKET_TO_FIGHT(player.getFight(), team, "#", player.getId(), player.getName(), msg)
                    return
                }
                if (Logging.USE_LOG)
                    Logging.getInstance().write("DefaultMessage", player.getName() + " > Map " + player.getCurMap().getId() + " > " + msg)
                if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                        msg = Formulas.translateMsg(msg)
                if (player.getFight() == null)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(player.getCurMap(), "", player.getId(), player.getName(), msg)
                else
                    SocketManager.GAME_SEND_cMK_PACKET_TO_FIGHT(player.getFight(), 7, "", player.getId(), player.getName(), msg)
                }
            '^' -> {
                msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                var x: Long = 0
                x = System.currentTimeMillis() - timeLastIncarnamMsg
                if (x < 30000) {
                    x = (30000 - x) / 1000 //Gato antiflood
                    SocketManager.GAME_SEND_Im_PACKET(player, "0115;" + ((java.lang.Math.ceil((x).toDouble())).toInt() + 1))
                    return
                }
                if (msg.equals(lastMsg)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "184")
                    return
                }
                if (player.getLevel() > 150)
                    return
                timeLastIncarnamMsg = System.currentTimeMillis()
                msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                lastMsg = msg
                if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if ((player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId())== 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_INCARNAM_CHAT(player, "^", player.getId(), player.getName(), msg)
                }
            '#' -> {
                if (!player.get_canaux().contains(packet[2] + ""))
                    return
                if (player.getFight() != null) {
                    msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                    val team = player.getFight().getTeamId(player.getId())
                    if (team == -1)
                        return
                    if (Logging.USE_LOG)
                        Logging.getInstance().write("TeamMessage", player.getName() + " > " + player.getFight() + " > " + msg)
                    if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                            msg = Formulas.translateMsg(msg)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_FIGHT(player.getFight(), team, "#", player.getId(), player.getName(), msg)
                }

                }
            '$' -> run {
                if (!this.player!!.get_canaux().contains(packet[2] + ""))
                    return
                if (this.player!!.getParty() == null)
                    return@run
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging.USE_LOG)
                    Logging.getInstance().write("PartyMessage", this.player!!.getName() + " > " + this.player!!.getParty() + " > " + msg)
                if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_GROUP(this.player!!.getParty()!!, "$", this.player!!.getId(), this.player!!.getName(), msg)
                }
            ':' -> {
                if (!player.get_canaux().contains(packet[2] + ""))
                    return
                var l: Long = 0
                if (player.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
                    return
                }
                if (player.cantCanal()) {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡No tienes permiso para hablar en este canal!", "B9121B")
                } else if (player.isInPrison()) {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡Estás en prisión, imposible hablar en este canal!", "B9121B")
                } else {
                    if (player.getGroupe() == null) {
                        l = System.currentTimeMillis() - timeLastTradeMsg
                        if (l < 50000) {
                            l = (50000 - l) / 1000 //Se cálculo la diff?rence en segundos
                            SocketManager.GAME_SEND_Im_PACKET(player, "0115;" + ((java.lang.Math.ceil((l).toDouble())).toInt() + 1))
                            return
                        }
                    }
                    timeLastTradeMsg = System.currentTimeMillis()
                    msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                    if (Logging.USE_LOG)
                        Logging.getInstance().write("TradeMessage", player.getName() + " > " + msg)
                    if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if ((player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId())== 10844)
                            msg = Formulas.translateMsg(msg)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_ALL(player, ":", player.getId(), player.getName(), msg)
                }
                }
            '@' -> {
                if (player.getGroupe() == null)
                    return
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging.USE_LOG)
                    Logging.getInstance().write("AdminMessage", player.getName() + " > " + msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_ADMIN("@", player.getId(), player.getName(), msg)
                }
            '?' -> {
                if (!player.get_canaux().contains(packet[2] + ""))
                    return
                if (player.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
                    return
                }
                var j: Long = 0
                if (player.cantCanal()) {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡No tienes permiso para hablar en este canal!", "B9121B")
                } else if (player.isInPrison()) {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡Estás en prisión, imposible hablar en este canal!", "B9121B")
                } else {
                    if (player.getGroupe() == null) {
                        j = System.currentTimeMillis() - timeLastRecrutmentMsg
                        if (j < 40000){
                            j = (40000 - j) / 1000 //Se cálculo la diff?rence en segundos
                            SocketManager.GAME_SEND_Im_PACKET(player, "0115;" + ((java.lang.Math.ceil((j).toDouble())).toInt() + 1))
                            return
                        }
                    }
                    timeLastRecrutmentMsg = System.currentTimeMillis()
                    msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                    if (Logging.USE_LOG)
                        Logging.getInstance().write("RecruitmentMessage", player.getName() + " > " + msg)
                    if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if ((player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId())== 10844)
                            msg = Formulas.translateMsg(msg)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_ALL(player, "?", player.getId(), player.getName(), msg)
                }
                }
            '%' -> {
                if (!player.get_canaux().contains(packet[2] + ""))
                    return
                if (player.getGuild() == null)
                    return
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging.USE_LOG)
                    Logging.getInstance().write("GuildMessage", player.getName() + " > " + player.get_guild()!!.name + " > " + msg)
                if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if ((player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId())== 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_GUILD((player.getGuild())!!, "%", player.getId(), player.getName(), msg)
                }
            '!' -> {
                if (!player.get_canaux().contains(packet[2] + ""))
                    return
                if (player.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
                    return
                }
                if (player.get_align().toInt() == 0)
                    return
                if (player.getDeshonor() >= 1) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "183")
                    return
                }
                var k: Long = 0
                k = System.currentTimeMillis() - timeLastAlignMsg
                if (k < 30000) {
                    k = (30000 - k) / 1000 //Se cálculo la diff?rence en segundos
                    SocketManager.GAME_SEND_Im_PACKET(player, "0115;" + ((java.lang.Math.ceil((k).toDouble())).toInt() + 1))
                    return
                }
                timeLastAlignMsg = System.currentTimeMillis()
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging.USE_LOG)
                    Logging.getInstance().write("AlignMessage", player.getName() + " > " + msg)
                if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_ALIGN("!", player.getId(), player.getName(), msg, player)
                }
            else -> {
                val nom = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0]
                msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                if (!(nom.length <= 1)) {
                    val target = World.world.getPlayerByName(nom)
                    if (target == null || target.getAccount() == null || target.getGameClient() == null) {
                        SocketManager.GAME_SEND_CHAT_ERROR_PACKET(client, nom)
                        return
                    }
                    if (target.getAccount().isEnemyWith(player.getAccount().id) || !target.isDispo(player)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "114;" + target.getName())
                        return
                    }
                    if (msg.equals(lastMsg)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "184")
                        return
                    }
                    if (player.getGroupe() == null && target.isInvisible()) {
                        SocketManager.GAME_SEND_CHAT_ERROR_PACKET(client, nom)
                        return
                    }
                    if (target.mpToTp) {
                        if (player.getFight() != null)
                            return
                        player.thatMap = player.getCurMap().getId().toInt()
                        player.thatCell = player.getCurCell()!!.getId()
                        player.teleport(target.getCurMap().getId(), target.getCurCell()!!.getId())
                        return
                    }

                    if (Logging.USE_LOG)
                        Logging.getInstance().write("PrivateMessage", player.getName() + " a " + target.getName() + " > " + msg)
                    if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if (player.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                            msg = (Formulas.translateMsg(msg))
                    SocketManager.GAME_SEND_cMK_PACKET(target, "F", player.getId(), player.getName(), msg)
                    SocketManager.GAME_SEND_cMK_PACKET(player, "T", target.getId(), target.getName(), msg)
                    if(target.getAccount().isMuted())
                        client.send("Im0168;" + target.getName() + "~" + target.getAccount().muteTime)
                }
            }
        }
    }

    private fun whoIs(packet: String) {
        var packet = packet
        packet = packet.substring(2)
        val player = World.world.getPlayerByName(packet)
        if (player == null) {
            if (packet.isEmpty())
                SocketManager.GAME_SEND_BWK((this.player)!!, this.player!!.getAccount().pseudo + "|1|" + this.player!!.getName() + "|" + (if (this.player!!.getCurMap().getSubArea() != null) this.player!!.getCurMap().getSubArea()!!.area!!.id else "-1"))
            else
                this.player!!.send("PIEn" + packet)
        } else {
            if (!player.isOnline()) {
                this.player!!.send("PIEn" + player.getName())
                return
            }
            if (this.player!!.getAccount().isFriendWith(player.getId()))
                SocketManager.GAME_SEND_BWK(this.player!!, player.getAccount().pseudo + "|1|" + player.getName() + "|" + (if (player.getCurMap().getSubArea() != null) player.getCurMap().getSubArea()!!.area!!.id else "-1"))
            else if (player == this.player)
                SocketManager.GAME_SEND_BWK(this.player!!, this.player!!.getAccount().pseudo + "|1|" + this.player!!.getName() + "|" + (if (this.player!!.getCurMap().getSubArea() != null) this.player!!.getCurMap().getSubArea()!!.area!!.id else "-1"))
            else
                SocketManager.GAME_SEND_BWK(this.player!!, player.getAccount().pseudo + "|1|" + player.getName() + "|-1")
        }
    }

    private fun chooseState(packet: String) {
        when (packet[2]) {
            'A' -> {
                val player = this.player!!
                if (player._isAbsent) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "038")
                    player._isAbsent = false
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "037")
                    player._isAbsent = true
                }
            }
            'I' -> {
                val player = this.player!!
                if (player._isInvisible) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "051")
                    player._isInvisible = false
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "050")
                    player._isInvisible = true
                }
            }
        }
    }

    // T?l?portation de MJ
    private fun goToMap(packet: String) {
        val player = this.player ?: return
        if (this.player == null || player.getGroupe() == null)
            return
        if (player.getGroupe()?.isPlayer() == true)
            return

        val datas = packet.substring(3)
        if (datas.isEmpty())
            return
        val coordinates = java.util.regex.Pattern.compile(",").split(datas)
        if (coordinates.size < 2)
            return
        var MapX: Int = 0
        var MapY: Int = 0
        try {
            // (Accepte).toInt() également une coordonnée décimale issue d'un atlas redimensionné.
            MapX = (java.lang.Math.round(coordinates[0].toDouble())).toInt()
            MapY = (java.lang.Math.round(coordinates[1].toDouble())).toInt()
        } catch (ignored: NumberFormatException) {
            return
        }
        if (!tryDirectMapTeleport(MapX, MapY)) {
            player.sendMessage("<b>Teletransporte MJ :</b> ningún mapa de superficie jugable en [" + MapX + "," + MapY + "].")
        }
    }

    private fun tryDirectMapTeleport(mapX: Int, mapY: Int): Boolean {
        if (this.player == null || this.player!!.getFight() != null)
            return false
        val pool = getDirectTeleportCandidates(mapX, mapY, this.player?.getCurMap())
        for (candidate in pool) {
            if (candidate == null)
                continue
            val candidateCell = candidate.getRandomFreeCellId()
            if (candidateCell >= 0 && candidate.getCase(candidateCell) != null) {
                val player = this.player!!
                player.teleportWithFollowers(player, candidate.getId(), candidateCell)
                return true
            }
        }
        return false
    }
}
