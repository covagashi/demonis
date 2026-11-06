/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: Account.java
Descripción: Centralise los puntos tienda para funcionar con Azuriom o directement con demonis_login en modo local.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package client;

import command.administration.Group;
import common.SocketManager;
import database.Database;
import game.GameClient;
import game.world.World;
import hdv.HdvEntry;
import kernel.Config;
import `object`.GameObject;

import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.LoggerFactory
import fight.playerDisconnect

private val log = LoggerFactory.getLogger("client.Account")

class Account(guid: Int, name: String, pseudo: String,
              answer: String, banned: Boolean,
              lastIp: String, lastConnectionDate: String, friends: String,
              enemy: String, subscriber: Long, muteTime: Long, mutePseudo: String?,
              lastVoteIP: String?, heureVote: String, vip: Int, oldpoints: Int, creationDate: String) {
    var id: Int = guid
    var name: String = name
    var pseudo: String = pseudo
    var answer: String = answer
    var currentIp: String = ""
    var lastIP: String = ""
    var lastConnectionDate: String = ""
    private var _oldpoints: Int = oldpoints
    var oldpoints: Int
        get() = _oldpoints
        set(i) {
            _oldpoints = i
            Database.getStatics().accountData.updatePoints(id, _oldpoints)
        }
    private var _muteTime: Long = muteTime
    private var _mutePseudo: String? = mutePseudo
    var banned: Boolean = banned
    private var subscriber: Long = subscriber
    private var _bankKamas: Long = 0
    var currentPlayer: Player? = null
    var gameClient: GameClient? = null
    private var state: Byte = 0
    var lastVoteIP: String? = lastVoteIP
    var heureVote: Long = 0
    val bank: MutableList<GameObject> = ArrayList()
    private val friends: MutableList<Int> = ArrayList()
    private val enemys: MutableList<Int> = ArrayList()
    private var hdvsItems: MutableMap<Int, ArrayList<HdvEntry>>? = null
    var vip: Int = vip
    private var accountweb: AccountWeb? = null
    var accWebID: Int = 0
        private set
    @JvmField
    var creationDate: String? = creationDate

    init {
        this.lastIP = lastIp
        this.lastConnectionDate = lastConnectionDate
        this.hdvsItems = World.uncheckedCast(World.world.getMyItems(guid))

        if (heureVote.equals("", ignoreCase = true)) this.heureVote = 0
        else this.heureVote = heureVote.toLong()

        //Carga de la lista de amiga
        if (!friends.equals("", ignoreCase = true)) {
            for (f in friends.javaSplit(";")) {
                try {
                    this.friends.add(f.toInt())
                } catch (e: Exception) {
                    log.error("Error", e)
                }
            }
        }
        //Carga de la lista de Enemigo
        if (!enemy.equals("", ignoreCase = true)) {
            for (e in enemy.javaSplit(";")) {
                try {
                    this.enemys.add(e.toInt())
                } catch (e1: Exception) {
                    log.error("Error", e1)
                }
            }
        }
        //Carga de la banco
        val bank = Database.getDynamics().bankData.get(guid)
        if (bank == null) {
            Database.getDynamics().bankData.add(guid)
        } else {
            this._bankKamas = bank.javaSplit("@")[0].toLong()
            var allItem = ""
            try {
                allItem = bank.javaSplit("@")[1]
            } catch (e2: Exception) {
            }
            if (allItem != "") {
                for (item in allItem.javaSplit("|")) {
                    if (item != "") {
                        val obj = World.world.getGameObject(item.toLong())
                        if (obj != null)
                            this.bank.add(obj)
                    }
                }
            }
        }
        if (!Database.getDynamics().giftData.existByAccount(guid))
            Database.getDynamics().giftData.create(guid)
    }


    fun hasBoutiqueAccount(): Boolean {
        return !Config.INSTANCE.AZURIOM || webAccount != null
    }

    fun getBoutiquePoints(): Int {
        if (!Config.INSTANCE.AZURIOM) {
            return oldpoints
        }
        val webAccount = webAccount
        return webAccount?.getPoints() ?: 0
    }

    fun setBoutiquePoints(value: Int) {
        val safeValue = Math.max(0, value)
        if (!Config.INSTANCE.AZURIOM) {
            oldpoints = safeValue
            return
        }
        val webAccount = webAccount
        if (webAccount != null) {
            webAccount.setPoints(safeValue)
        }
    }

    val webAccount: AccountWeb?
        get() {
            if (accountweb == null && Config.INSTANCE.AZURIOM) {
                try {
                    Database.getSites().accountWebData.loadWebAccountFromGameAccount(this)
                } catch (e: Exception) {
                    // Log and handle the excepción appropriately
                    log.error("Error en setBoutiquePoints", e)
                }
            }
            return accountweb
        }

    fun setWebaccount(c: AccountWeb) {
        accountweb = c
        accWebID = accountweb!!.id
    }

    fun mute(minutes: Short, pseudo: String) {
        if (minutes <= 0) return
        _muteTime = System.currentTimeMillis() + minutes * 60000
        _mutePseudo = pseudo
        Database.getStatics().accountData.update(this)
        if (this.currentPlayer != null) this.currentPlayer!!.send("Im117;" + pseudo + "~" + minutes)
    }

    fun unMute() {
        if (_muteTime == 0L) return
        _muteTime = 0
        _mutePseudo = ""
        Database.getStatics().accountData.update(this)
    }

    fun isMuted(): Boolean {
        if (_muteTime == 0L)
            return false
        if (_muteTime >= System.currentTimeMillis())
            return true
        _muteTime = 0
        _mutePseudo = ""
        Database.getStatics().accountData.update(this)
        return false
    }

    fun isBanned(): Boolean {
        return banned
    }

    val muteTime: Long
        get() {
            if (!isMuted())
                return 0
            return _muteTime
        }

    val mutePseudo: String
        get() {
            if (!isMuted())
                return ""
            return game.world.World.uncheckedCast(_mutePseudo)
        }

    fun parseBankObjectsToDB(): String {
        val str = StringBuilder()
        if (this.bank.isEmpty())
            return ""
        for (gameObject in this.bank)
            str.append(gameObject.guid).append("|")
        return str.toString()
    }

    var bankKamas: Long
        @Synchronized get() {
            feature.hdv.HdvSaleRuntime.requireBankAvailable(this)
            return _bankKamas
        }
        @Synchronized set(i) {
            feature.hdv.HdvSaleRuntime.requireBankAvailable(this)
            _bankKamas = i
            Database.getDynamics().bankData.update(this)
        }

    @Synchronized
    fun addBankKamas(delta: Long) {
        bankKamas = Math.addExact(bankKamas, delta)
    }

    /** Memory publicación only after the durable HDV receipt has been verified. */
    fun publishHdvBank(value: Long) {
        if (!Thread.holdsLock(this)) throw IllegalStateException("Account lock required")
        feature.frigost.quests.QuestPersistenceFence.assertExclusive()
        if (value < 0) throw IllegalArgumentException("Bank value")
        _bankKamas = value
    }

    val players: Map<Int, Player>
        get() {
            val players: MutableMap<Int, Player> = HashMap()
            CopyOnWriteArrayList(World.world.getPlayers()).stream().filter { player -> player != null }.filter { player -> player.getAccount() != null }
                    .filter { player -> player.getAccount().id == this.id }.forEach { player ->
                if (player.getGameClient() == null)
                    player.setAccount(this)
                players[player.getId()] = player
            }
            return players
        }


    fun isOnline(): Boolean {
        return this.gameClient != null
    }

    fun setState(state: Int) {
        this.state = state.toByte()
        Database.getStatics().accountData.update(this)
    }

    fun getState(): Byte {
        return state
    }

    fun setSubscribe() {
        this.subscriber = Database.getStatics().accountData.getSubscribe(this.id)
    }

    fun getSubscribeRemaining(): Long {
        if (!Config.INSTANCE.subscription)
            return 525600L
        val remaining = this.subscriber - System.currentTimeMillis()
        return if (remaining <= 0L) 0L else remaining
    }

    fun isSubscribe(): Boolean {
        if (!Config.INSTANCE.subscription)
            return true
        val remaining = this.subscriber - System.currentTimeMillis()
        return remaining > 0L
    }

    fun isSubscribeWithoutCondition(): Boolean {
        val remaining = this.subscriber - System.currentTimeMillis()
        return remaining > 0L
    }

    fun createPlayer(name: String, sexe: Int, classe: Int, color1: Int, color2: Int, color3: Int): Boolean {
        val perso = Player.CREATE_PERSONNAGE(name, sexe, classe, color1, color2, color3, this)
        return perso != null
    }

    fun deletePlayer(guid: Int) {
        if (this.players.containsKey(guid))
            World.world.removePlayer(this.players[guid]!!)
    }

    /*public void deleteBanque(int guid) {
        if (this.players.containsKey(guid))
            World.world.removePlayer(this.getPlayers().get(guid));
    }


    public void deleteAccount(int guid) {
        if (this.players.containsKey(guid))
            World.world.removePlayer(this.getPlayers().get(guid));
    }

    public void deleteAccount() {
         World.world.removeAccount(this.id);
    }*/


    fun sendOnline() {
        for (id in this.friends) {
            val player = World.world.getPlayer(id)
            if (player != null && player.is_showFriendConnection() && player.isOnline() && player.getAccount().isFriendWith(this.id))
                SocketManager.GAME_SEND_FRIEND_ONLINE(this.currentPlayer!!, player)
        }
    }

    fun addFriend(id: Int) {
        if (this.id == id) {
            SocketManager.GAME_SEND_FA_PACKET(this.currentPlayer!!, "Ey")
            return
        }

        val account = World.world.getAccount(id)

        if (account == null) {
            SocketManager.GAME_SEND_MESSAGE(this.currentPlayer!!, "La cuenta no existe.")
            return
        }

        val player = account.currentPlayer // Él es llegado que el personaje sea null mientras que ... no !

        if (player == null) {
            SocketManager.GAME_SEND_MESSAGE(this.currentPlayer!!, "El jugador no existe.")
            return
        }

        val group = player.getGroupe()

        if (group != null && !group.isPlayer()) {
            SocketManager.GAME_SEND_MESSAGE(this.currentPlayer!!, "Imposible añadir a un miembro del staff como amigo.")
            return
        }
        if (!this.friends.contains(id)) {
            this.friends.add(id)
            SocketManager.GAME_SEND_FA_PACKET(this.currentPlayer!!, "K" + account.pseudo + player.parseToFriendList(id))
            Database.getStatics().accountData.update(this)
        } else {
            SocketManager.GAME_SEND_FA_PACKET(this.currentPlayer!!, "Ea")
        }
    }

    fun removeFriend(id: Int) {
        if (this.friends.contains(id)) {
            val iterator = this.friends.iterator()
            while (iterator.hasNext())
                if (iterator.next() == id)
                    iterator.remove()
            Database.getStatics().accountData.update(this)
        }
        SocketManager.GAME_SEND_FD_PACKET(this.currentPlayer!!, "K")
    }

    fun isFriendWith(id: Int): Boolean {
        return friends.contains(id)
    }

    fun parseFriendListToDB(): String {
        var str = ""
        for (i in this.friends) {
            if (!str.equals("", ignoreCase = true))
                str += ";"
            str += i.toString() + ""
        }
        return str
    }

    fun parseFriendList(): String {
        val str = StringBuilder()
        if (this.friends.isEmpty())
            return ""
        for (i in this.friends) {
            val C = World.world.getAccount(i)
            if (C == null)
                continue
            str.append("|").append(C.pseudo)
            //se se para la si ningún personaje no es conectado
            if (!C.isOnline())
                continue
            val P = C.currentPlayer
            if (P == null)
                continue
            str.append(P.parseToFriendList(id))
        }
        return str.toString()
    }

    fun addEnemy(packet: String, guid: Int) {
        if (this.id == guid) {
            SocketManager.GAME_SEND_FA_PACKET(this.currentPlayer!!, "Ey")
            return
        }
        if (!this.enemys.contains(guid)) {
            this.enemys.add(guid)
            val Pr = World.world.getPlayerByName(packet)
            SocketManager.GAME_SEND_ADD_ENEMY(this.currentPlayer!!, Pr!!)
            Database.getStatics().accountData.update(this)
        } else
            SocketManager.GAME_SEND_iAEA_PACKET(this.currentPlayer!!)
    }

    fun removeEnemy(id: Int) {
        if (this.enemys.contains(id)) {
            val iterator = this.enemys.iterator()
            while (iterator.hasNext())
                if (iterator.next() == id)
                    iterator.remove()
            Database.getStatics().accountData.update(this)
        }
        SocketManager.GAME_SEND_iD_COMMANDE(this.currentPlayer!!, "K")
    }

    fun isEnemyWith(id: Int): Boolean {
        return enemys.contains(id)
    }

    fun parseEnemyListToDB(): String {
        var str = ""
        for (i in this.enemys) {
            if (!str.equals("", ignoreCase = true))
                str += ";"
            str += i.toString() + ""
        }
        return str
    }

    fun parseEnemyList(): String {
        val str = StringBuilder()
        if (this.enemys.isEmpty())
            return ""
        for (i in this.enemys) {
            val C = World.world.getAccount(i)
            if (C == null)
                continue
            str.append("|").append(C.pseudo)
            //se se para la si ningún personaje no es conectado
            if (!C.isOnline())
                continue
            val P = C.currentPlayer
            if (P == null)
                continue
            str.append(P.parseToEnemyList(id))
        }
        return str.toString()
    }

    fun recoverItem(lineId: Int): Boolean {
        if (this.currentPlayer == null || this.currentPlayer!!.getExchangeAction() == null)
            return false


        val currentPlayer = this.currentPlayer!!
        if ((currentPlayer.getExchangeAction().value as Int) >= 0)
            return false

        //int hdvID = Math.abs((Integer) this.currentPlayer.getExchangeAction().getValue());//Récupére l'ID de l'HDV
        var hdvID = -1
        if (Config.INSTANCE.HDV_GLOBAL) {
            hdvID = World.world.getHdv(-1)?.hdvId ?: -1
        } else {
            hdvID = World.world.getHdv(currentPlayer.getCurMap().getId().toInt())?.hdvId ?: -1
        }

        var entry: HdvEntry? = null
        try {
            val entries = this.hdvsItems!![hdvID]
            if (entries == null || entries.isEmpty())
                return false
            for (tempEntry in entries) {//Bucle en la lista de entrada de el HDV para encontrar un entrada con el mismo cheapestID que spécifié
                if (tempEntry.lineId == lineId) {//Si la bucle encuentra un objeto con el mismo cheapestID, para la bucle
                    entry = tempEntry
                    break
                }
            }
        } catch (e: NullPointerException) {
            log.error("Error en recoverItem", e)
            return false
        }

        if (entry == null)//Si entry == null cela veut dire que la boucle s'est effectué sans trouver d'item avec le meme cheapestID
            return false
        if (entry.buy)
            return false

        this.hdvsItems!![hdvID]!!.remove(entry)//Quita el objeto de la lista de objetos a vender del cuenta
        val obj = entry.gameObject

        if (currentPlayer.addObjetSimiler(obj!!, true, -1)) {
            World.world.removeGameObject(obj.guid) // Se elimina el id porque fusionné con aquellos ya presente
        } else {
            currentPlayer.addObjet(obj)       // Se añade el objeto al jugador
        }
        Database.getDynamics().hdvObjectData.delete(entry.gameObject!!.guid)
        World.world.getHdv(hdvID)?.delEntry(entry)//Quita el objeto de el HDV

        Database.getStatics().playerData.update(currentPlayer)
        return true
    }

    fun getHdvEntries(id: Int): Array<HdvEntry?> {
        val hdvsItems = this.hdvsItems!!
        if (hdvsItems[id] == null) return arrayOfNulls(1)
        val entries = arrayOfNulls<HdvEntry>(hdvsItems[id]!!.size)

        for (i in hdvsItems[id]!!.indices)
            entries[i] = hdvsItems[id]!![i]
        return entries
    }

    fun countHdvEntries(id: Int): Int {
        val hdvEntry = this.hdvsItems!![id]
        return hdvEntry?.size ?: 0
    }

    fun resetAllChars() {
        for (player in this.players.values) {
            try {
                if (player.getFight() != null) {
                    if (player.getParty() != null)
                        player.getParty()!!.leave(player)
                    player.setOnline(true)
                }

                if (player.getExchangeAction() != null)
                    GameClient.leaveExchange(player)

                if (player.getParty() != null)
                    player.getParty()!!.leave(player)

                if (player.getCurCell() != null && player.getCurCell()!!.getPlayers() != null && player.getCurCell()!!.getPlayers().contains(player))
                    player.getCurCell()!!.removePlayer(player)

                if (player.getCurMap() != null && player.isOnline())
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong())

                player.setOnline(false)
            } catch (e: Exception) {
                log.error("Error en resetAllChars", e)
                log.info("Imposible desconectar correctamente la cuenta " + this.name + " et son personnage " + player.getName() + " : " + e.message)
            }
        }
    }

    fun disconnect(player: Player) {
        feature.telemetry.PlaySessions.end(player)
        feature.league.League.onLeave(player) // Sprint 44: desconectarse saca de la cola puntuada.
        if (this.gameClient != null) this.gameClient!!.cancelHarvest()
        Database.getStatics().accountData.setLogged(this.id, 0)
        Database.getStatics().playerData.updateAllLogged(this.id, 0)
        Database.getStatics().playerData.update(player)

        if (player.getExchangeAction() != null)
            GameClient.leaveExchange(player)
        if (player.getParty() != null)
            player.getParty()!!.leave(player)
        if (player.getMount() != null)
            Database.getStatics().mountData.update(player.getMount()!!)

        if (player.getFight() != null) {
            if (player.getFight().playerDisconnect(player, false)) {
                Database.getStatics().playerData.update(player)
                return
            }
        } else {
            if (player.getSlaveLeader() != null) {
                player.getSlaveLeader()!!.PlayerList1.remove(player)
                SocketManager.GAME_SEND_MESSAGE(player.getSlaveLeader()!!, "<b>(Information) " + player.getName() + "</b> ya no forma parte de tus Seguidores")
                player.setSlaveLeader(null)
            }

            if (player.PlayerList1.isNotEmpty()) {

                for (slave in player.PlayerList1) {
                    SocketManager.GAME_SEND_MESSAGE(slave, "<b>(Information) " + player.getName() + " </b> ya no es tu maestro porque se ha desconectado !")
                    if (player.ipdrop) {
                        SocketManager.GAME_SEND_MESSAGE(slave, "<b>(Information) " + player.getName() + " </b> ya no recoge tus drops !")
                    }
                    if (player.oneWindows) {
                        SocketManager.GAME_SEND_MESSAGE(slave, "<b>(Information) " + player.getName() + " </b> ya no juega tu turno !")
                    }
                }
                player.PlayerList1.clear()
                player.ipdrop = false
                player.oneWindows = false

            }

            if (player.controleinvo) {
                player.controleinvo = false
            }
        }
        this.currentPlayer = null
        this.gameClient = null
        this.currentIp = ""

        for (character in this.players.values)
            Database.getStatics().playerData.update(character)

        player.resetVars()
        this.resetAllChars()
        Database.getStatics().accountData.update(this)
        World.world.logger.info("El jugador " + player.getName() + " se ha desconectado.")
    }

    fun updateVote(hour: String, ip: String) {
        if (hour.equals("", ignoreCase = true)) this.heureVote = 0
        else this.heureVote = hour.toLong()
        this.lastVoteIP = ip
    }

    companion object {
        @JvmStatic
        fun getFirstPlayer(test: Account): Player? {
            val players = test.players

            return players[0]
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

