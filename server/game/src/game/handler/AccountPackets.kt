package game.handler

import `object`.GameObject
import client.Account
import client.Player
import common.Formulas
import common.SocketManager
import database.Database
import game.GameClient
import game.GameServer
import game.world.World
import java.util.*
import kernel.Config
import kernel.Constant
import kernel.Logging
import org.apache.mina.core.session.IoSession
import org.slf4j.LoggerFactory
import util.NameGenerator
import util.lang.Lang
import client.NerfSpell
import client.addObjet
import client.Restat_Stats
import client.boostStats2
import client.OnJoinGame
import client.revive
import client.changeColor

private val log = LoggerFactory.getLogger("game.handler.AccountPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class AccountPackets(private val client: GameClient) {
    private var account: Account? get() = client.account; set(v) { client.account = v }
    private var language: Byte get() = client.language; set(v) { client.language = v }
    private var logger: org.slf4j.Logger? get() = client.logger; set(v) { client.logger = v }
    private var player: Player? get() = client.player; set(v) { client.player = v }
    private var preparedKeys: String? get() = client.preparedKeys; set(v) { client.preparedKeys = v }
    private var session: IoSession? get() = client.session; set(v) { client.session = v }

    /**
     * AccountPacket *
     */
    fun parseAccountPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                addCharacter(packet)
            }
            'B' -> {
                boostStats(packet)
            }
            'D' -> {
                deleteCharacter(packet)
            }
            'E' -> {
                when (packet[2])
                {
                    'c' -> {
                        val player = this.player!!
                        if(player.getFight() == null)
                        {
                            player.changeColor(packet)
                        }
                    }
                    'i' -> {
                        when (packet[3])
                        {
                            '1' -> {
                                client.MorphitemChange(packet, this.player)
                            }
                            '0' -> {
                                client.MorphItemDiscard(packet, this.player)
                            }
                        }
                    }
                }
                // GameClient.java:1766: el case 'E' no tiene break y cae en 'f'. El Java
                // responde a cada AE con la posición en cola (Af); se reproduce.
                getQueuePosition()
            }
            'f' -> {
                getQueuePosition()
            }
            'g' -> {
                getGifts(packet.substring(2))
            }
            'G' -> {
                attributeGiftToCharacter(packet.substring(2))
            }
            'i' -> {
                sendIdentity(packet)
            }
            'k' -> {
                //setKeyIndex((packet.substring(2), 16).toByte())
            }
            'L' -> {
                getCharacters(/*(packet.length == 2)*/)
            }
            'R' -> {
                retry((packet.substring(2)).toInt())
            }
            'p' -> {
                when (packet[2]) {
                    'c' -> {
                        val player = this.player!!
                        if(!player.isMorph()) {
                            if(player.getFight() == null) {
                                player.Restat_Stats(true)
                                Database.getStatics().playerData.update(player)
                                SocketManager.GAME_SEND_MESSAGE(player, "Tus características y tu parchoteo han sido reiniciados.", "2997F1")
                            }
                            else{
                                SocketManager.GAME_SEND_MESSAGE(player, "No puedes restat en combate", "B9121B")
                            }
                        }
                        else{
                            SocketManager.GAME_SEND_MESSAGE(player, "No puedes restat en el estado actual", "B9121B")
                        }
                    }
                    'k' -> {
                        val player = this.player!!
                        if(!player.isMorph()) {
                            if(player.getFight() == null) {
                                player.Restat_Stats(false)
                                Database.getStatics().playerData.update(player)
                                SocketManager.GAME_SEND_MESSAGE(player, "Tus características han sido reiniciadas conservando tu parchoteo.", "2997F1")
                            }
                            else{
                                SocketManager.GAME_SEND_MESSAGE(player, "No puedes restat en combate", "B9121B")
                            }
                        }
                        else{
                            SocketManager.GAME_SEND_MESSAGE(player, "No puedes restat en el estado actual", "B9121B")
                        }
                    }
                    's' -> {
                        val id = (packet.substring(3)).toInt()
                        val player = this.player!!
                        if (player.NerfSpell(id))
                        {
                            SocketManager.GAME_SEND_MESSAGE(player, "Tu hechizo ha bajado bien un nivel y tus puntos de hechizo devueltos.", "2997F1")

                        }
                        else
                        {
                            SocketManager.GAME_SEND_MESSAGE(player, "Tu hechizo no ha sido bajado de nivel, se ha producido un error.", "2997F1")

                        }
                    }
                }
            }
            'S' -> {
                setCharacter(packet)
            }
            'T' -> {
                sendTicket(packet)
            }
            'V' -> {
                requestRegionalVersion()
            }
            'P' -> {
                val name = NameGenerator.nameGenerator
                        .compose((java.lang.Math.random() * 3 + Formulas.getRandomValue(1, 5)).toInt())
                SocketManager.send(client, "APK" + name)
            }
        }
    }

    private fun addCharacter(packet: String) {
        val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        if (Database.getStatics().playerData.exist(infos[0])) {
            SocketManager.GAME_SEND_NAME_ALREADY_EXIST(client)
            return
        }
        //Validation du nom du this.playernnage
        var isValid = true
        val name = infos[0].lowercase()
        //V?rifie primero si él contiene de termes d?acaba
        if (name.length > 20 || name.length < 3 || name.contains("modo") || name.contains("admin") || name.contains("putain") || name.contains("administrateur") || name.contains("puta")) {
            isValid = false
        }

        //Si el nombre pasada el prueba, se v?rifie que los caract?re entr? su correcto.
        if (isValid) {
            var tiretCount = 0
            var exLetterA = ' '
            var exLetterB = ' '
            for (curLetter in name.toCharArray()) {
                if (!((curLetter >= 'a' && curLetter <= 'z') || curLetter == '-')) {
                    isValid = false
                    break
                }
                if (curLetter == exLetterA && curLetter == exLetterB) {
                    isValid = false
                    break
                }
                if (curLetter >= 'a' && curLetter <= 'z') {
                    exLetterA = exLetterB
                    exLetterB = curLetter
                }
                if (curLetter == '-') {
                    if (tiretCount >= 1) {
                        isValid = false
                        break
                    } else {
                        tiretCount++
                    }
                }
            }
        }
        //Si el nombre es inválido
        if (!isValid) {
            SocketManager.GAME_SEND_NAME_ALREADY_EXIST(client)
            return
        }
        val account = this.account!!
        if (account.players.size >= 5) {
            SocketManager.GAME_SEND_CREATE_PERSO_FULL(client)
            return
        }
        if (account.createPlayer(infos[0], (infos[2]).toInt(), (infos[1]).toInt(), (infos[3]).toInt(), (infos[4]).toInt(), (infos[5]).toInt())) {
            SocketManager.GAME_SEND_CREATE_OK(client)
            SocketManager.GAME_SEND_PERSO_LIST(client, (account.players as java.util.Map<Int, Player>), account.getSubscribeRemaining())
        } else {
            SocketManager.GAME_SEND_CREATE_FAILED(client)
        }
    }

    private fun boostStats(packet: String) {
        // Format 1.43.7 (cf. AS2 Account.as) : AB<bonusID>|<quantity>
        var stat = 0
        var capital = 1
        try {
            val parts = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            stat = (parts[0]).toInt()
            if (parts.size > 1) capital = (parts[1]).toInt()
        } catch (e: Exception) {
            log.error("Error en boostStats", e)
            SocketManager.GAME_SEND_MESSAGE((this.player)!!, "Boost inválido")
            return
        }
        this.player!!.boostStats2(stat, capital)
    }

    private fun deleteCharacter(packet: String) {
        val split = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        val GUID = (split[0]).toInt()
        val answer = if (split.size > 1) split[1] else ""
        val account = this.account!!
        if (account.players.containsKey(GUID) && !account.players.get(GUID)!!.isOnline) {
            if (account.players.get(GUID)!!.level < 20 || (account.players.get(GUID)!!.level >= 20 && answer.equals(account.answer.replace(" ", "%20")))) {
                account.deletePlayer(GUID)
                SocketManager.GAME_SEND_PERSO_LIST(client, (account.players as java.util.Map<Int, Player>), account.getSubscribeRemaining())
            } else {
                SocketManager.GAME_SEND_DELETE_PERSO_FAILED(client)
            }
        } else {
            SocketManager.GAME_SEND_DELETE_PERSO_FAILED(client)
        }
    }

    fun getQueuePosition() {
        SocketManager.MULTI_SEND_Af_PACKET(client, 1, 1, 1, 1)
        //SocketManager.MULTI_SEND_Af_PACKET(this, this.queuePlace.getPlace(), QueueThreadPool.executor.getQueue().size, 0, 1)
    }

    private fun getGifts(packet: String) {
        when (packet.uppercase()) {
            "FR" -> this.language = Lang.FRENCH
            "EN" -> this.language = Lang.ENGLISH
            "ES" -> this.language = Lang.SPANISH
            else -> this.language = Lang.ENGLISH
        }

        val gifts = Database.getDynamics().giftData.getByAccount(this.account!!.id)
        if (gifts == null)
            return
        if (!gifts.isEmpty()) {
            var data = ""
            var item = -1
            for (`object` in java.util.regex.Pattern.compile(";").split(gifts)) {
                val id = (`object`.javaSplit(",")[0]).toInt()
                val qua = (`object`.javaSplit(",")[1]).toInt()

                if (data.isEmpty()) data = "1~" + java.lang.Integer.toString(id, 16) + "~" + java.lang.Integer.toString(qua, 16) + "~~" + World.world.getObjTemplate(id)!!.getStrTemplate()
                else data += ";1~" + java.lang.Integer.toString(id, 16) + "~" + java.lang.Integer.toString(qua, 16) + "~~" + World.world.getObjTemplate(id)!!.getStrTemplate()
                if (item == -1) item = id
            }
            SocketManager.GAME_SEND_Ag_PACKET(client, item, data)
        }
    }

    private fun attributeGiftToCharacter(packet: String) {
        val infos = java.util.regex.Pattern.compile("\\|").split(packet)
        val template = (infos[0]).toInt()
        val player = World.world.getPlayer((infos[1]).toInt())
        if (player == null)
            return

        var gifts = Database.getDynamics().giftData.getByAccount(this.account!!.id)
        if (gifts!!.isEmpty())
            return

        for (data in java.util.regex.Pattern.compile(";").split(gifts)) {
            val split = java.util.regex.Pattern.compile(",").split(data)
            val id = (split[0]).toInt()
            if (id == template) {
                val qua = (split[1]).toInt()
                val jp = (split[2]).toInt()
                var obj: GameObject? = null
                if (qua == 1) {
                    obj = World.world.getObjTemplate(template)!!.createNewItem(qua, (jp == 1),0)
                    if (player.addObjet((obj)!!, true))
                        World.world.addGameObject((obj), true)
                    if(obj.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE)
                        obj.setMountStats(player, null, true).setToMax()
                    val str1 =(id).toString()+ "," + qua + "," + jp
                    val str2 =(id).toString()+ "," + qua + "," + jp + ";"
                    val str3 = ";" + id + "," + qua + "," + jp
                    gifts = gifts!!.replace(str2, "").replace(str3, "").replace(str1, "")
                } else {
                    obj = World.world.getObjTemplate(template)!!.createNewItem(1, (jp == 1),0)
                    if (player.addObjet((obj)!!, true))
                        World.world.addGameObject((obj), true)
                    if(obj.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE)
                        obj.setMountStats(player, null, true).setToMax()
                    val str1 =(id).toString()+ "," + qua + "," + jp
                    val str2 =(id).toString()+ "," + qua + "," + jp + ";"
                    val str3 = ";" + id + "," + qua + "," + jp
                    val cstr1 =(id).toString()+ "," + (qua - 1) + "," + jp
                    val cstr2 =(id).toString()+ "," + (qua - 1) + "," + jp + ";"
                    val cstr3 = ";" + id + "," + (qua - 1) + "," + jp
                    gifts = gifts!!.replace(str2, cstr2).replace(str3, cstr3).replace(str1, cstr1)
                }
                Database.getDynamics().giftData.update(player.getAccID(), (gifts))
            }
        }

        Database.getStatics().playerData.update(player)
        if (gifts!!.isEmpty())
            player.send("AG")
        else {
            this.getGifts("")
            player.send("AG")
        }
    }

    private fun sendIdentity(packet: String) {}

    fun getCharacters() {
        val account = this.account ?: return
        account.gameClient = client
        for (player in account.players.values) {
            if (player != null)
                if (player.fight != null && player.fight!!.getFighterByPerso(player) != null) {
                    this.player = player
                    this.player!!.OnJoinGame()
                    return
                }
        }

        SocketManager.GAME_SEND_PERSO_LIST(client, (account.players as java.util.Map<Int, Player>), account.getSubscribeRemaining())
    }

    private fun retry(id: Int) {
        val account = this.account ?: return
        val player = account.players.get(id)
        if(player != null) {
            player.revive()
            SocketManager.GAME_SEND_PERSO_LIST(client, (account.players as java.util.Map<Int, Player>), account.getSubscribeRemaining())
        } else {
            client.getSession().write("BN")
        }
    }

    private fun setCharacter(packet: String) {
        val id = (packet.substring(2)).toInt()
        val account = this.account ?: return
        if (account.players.get(id) != null) {
            this.player = account.players.get(id)
            this.logger = LoggerFactory.getLogger("game.client")
            if (this.player != null) {
                if (this.player!!.isDead().toInt() == 1 && Config.INSTANCE.HEROIC)
                    client.getSession().write("BN")
                else
                    this.player!!.OnJoinGame()
                return
            }
        }
        SocketManager.GAME_SEND_PERSO_SELECTION_FAILED(client)
    }

    private fun sendTicket(packet: String) {
        try {
            val id = (packet.substring(2)).toInt()
            this.account = GameServer.getAndDeleteWaitingAccount(id)
            if (this.account == null) {
                SocketManager.GAME_SEND_ATTRIBUTE_FAILED(client)
                client.kick()
            } else {
                logger = LoggerFactory.getLogger(this.account!!.name)
                val ip = game.filter.ProxyProtocolFilter.remoteIp(this.session!!)
                if (game.filter.AccountsPerIp.refuses(ip, this.account!!, World.world.getAccounts(), Config.INSTANCE.MAX_ACCOUNTS_PER_IP)) {
                    LoggerFactory.getLogger("security.AccountIpLimit").info("Cuenta {} rechazada: {} ya tiene {} cuentas conectadas", this.account!!.name, ip, Config.INSTANCE.MAX_ACCOUNTS_PER_IP)
                    this.account = null
                    client.send(game.filter.AccountsPerIp.REFUSED_PACKET)
                    // closeOnFlush: closeNow tiraría el ATEi antes de enviarlo.
                    client.getSession().closeOnFlush()
                    return
                }
                if(this.account!!.gameClient != null)
                    this.account!!.gameClient!!.kick()
                this.account!!.gameClient = client
                this.account!!.currentIp = ip
                Database.getStatics().accountData.setLogged(this.account!!.id, 1)
                //logger.info("new account connected {} ", this.account.getName() + " > " + ip)
                if (Logging.USE_LOG)
                Logging.getInstance().write("AccountIpConnect", this.account!!.name + " > " + ip)
                if(Config.INSTANCE.ENCRYPT_PACKET){
                    //String key = generateKey()
                    client.getSession().write("ATK18fd8ad4a38cdd0432248a76f8f148ceb")
                    this.preparedKeys = common.CryptManager.prepareKey("8fd8ad4a38cdd0432248a76f8f148ceb")
                } else {
                    client.getSession().write("ATK0")
                }
            }
        } catch (e: Exception) {
            log.error("Error en sendTicket", e)
            SocketManager.GAME_SEND_ATTRIBUTE_FAILED(client)
            client.kick()
        }
    }

    private fun requestRegionalVersion() {
        SocketManager.GAME_SEND_AV0(client)
    }
}
