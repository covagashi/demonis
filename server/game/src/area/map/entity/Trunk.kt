package area.map.entity

import client.Account
import client.Player
import common.SocketManager
import database.Database
import game.action.ExchangeAction
import game.world.World
import kernel.Constant
import `object`.GameObject

import java.util.ArrayList
import java.util.HashMap
import client.getSimilarItem
import client.removeItem

class Trunk(var id: Int, var houseId: Int, var mapId: Short, var cellId: Int) {

    var key: String? = null
    var ownerId: Int = 0
    var kamas: Long = 0
    var player: Player? = null
    private var `object` = HashMap<Long, GameObject>()

    fun setObjects(`object`: String) {
        for (item in `object`.javaSplit("|")) {
            if (item == "")
                continue
            val infos = item.javaSplit(":")
            val guid = java.lang.Long.parseLong(infos[0])

            val obj = World.world.getGameObject(guid) ?: continue
            this.`object`[obj.guid] = obj
        }
    }

    fun getObject(): Map<Long, GameObject> {
        return `object`
    }

    fun setObject(`object`: java.util.Map<Long, GameObject>) {
        this.`object` = HashMap<Long, GameObject>()
        this.`object`.putAll(`object` as MutableMap<Long, GameObject>)
    }

    fun Lock(P: Player) {
        SocketManager.GAME_SEND_KODE(P, "CK1|8")
    }

    fun enter(player: Player) {
        if (player.fight != null || player.exchangeAction != null)
            return

        val house = World.world.getHouse(houseId)

        if (house!!.ownerId == player.accID && this.ownerId != player.accID)
            this.ownerId = player.accID
        if (this.ownerId == player.accID || (player.getGuild() != null && player.getGuild()!!.id == house.guildId && house.canDo(Constant.C_GNOCODE)) || (player.groupe != null && player.groupe!!.id > 0)) {
            player.exchangeAction = ExchangeAction(ExchangeAction.IN_TRUNK, this)
            open(player, "-", true)
        } else if (player.getGuild() == null && house.canDo(Constant.C_OCANTOPEN))
            SocketManager.GAME_SEND_MESSAGE(player, "¡Este cofre solo puede abrirse por miembros del gremio!")
        else if (this.ownerId > 0)
            SocketManager.GAME_SEND_KODE(player, "CK0|8")
    }

    fun isTrunk(P: Player, t: Trunk): Boolean//Saber Si es su cofre
    {
        return t.ownerId == P.accID
    }

    fun parseToTrunkPacket(): String {
        val packet = StringBuilder()

        for (obj in this.`object`.values)
            packet.append("O").append(obj.parseItem()).append(";")
        if (kamas != 0L)
            packet.append("G").append(kamas)
        return packet.toString()
    }

    fun addInTrunk(guid: Long, qua: Int, P: Player) {
        if (feature.frigost.quests.QuestPersonalItems.personal(P.items[guid])) return

        if (qua <= 0)
            return
        if ((P.exchangeAction!!.value as Trunk).id != id)
            return

        if (this.`object`.size >= 200) // Lo más gran por eso si un admin añade de objetos vía la bdd...
        {
            SocketManager.GAME_SEND_MESSAGE(P, "¡Se ha alcanzado el número máximo de objetos de este cofre!")
            return
        }

        val PersoObj = World.world.getGameObject(guid) ?: return
        if (PersoObj.isAttach) return
        //Si el jugador no ha el objeto en su mochila ...
        if (P.items[guid] == null)
            return
        var str = ""

        //Si es un objeto equipado ...
        if (PersoObj.position != Constant.ITEM_POS_NO_EQUIPED)
            return

        var TrunkObj = getSimilarTrunkItem(PersoObj)
        val newQua = PersoObj.quantity - qua
        if (TrunkObj == null)//Si no y de objeto del mismo Template
        {
            //Se no queda objeto en la mochila
            if (newQua <= 0) {
                //Se quita el objeto de la mochila del jugador
                P.removeItem(PersoObj.guid)
                //Se pone el objeto de la mochila en el cofre, con la mismo cantidad
                this.`object`[PersoObj.guid] = PersoObj
                str = ("O+" + PersoObj.guid + "|" + PersoObj.quantity
                        + "|" + PersoObj.template.id + "|"
                        + PersoObj.parseStatsString())
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(P, guid)
            } else
            //Se queda de objetos al jugador
            {
                //se modifica la cantidad de objetos de la mochila
                PersoObj.quantity = newQua
                //Se añade el objeto al cofre y al mundo
                TrunkObj = GameObject.getCloneObjet(PersoObj, qua)
                World.world.addGameObject(TrunkObj, true)
                this.`object`[TrunkObj.guid] = TrunkObj
                //Envía de paquetes
                str = ("O+" + TrunkObj.guid + "|" + TrunkObj.quantity
                        + "|" + TrunkObj.template.id + "|"
                        + TrunkObj.parseStatsString())
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, PersoObj)
            }
        } else
        // Se había un objeto del mismo template
        {
            //Se no queda objeto en la mochila
            if (newQua <= 0) {
                //Se quita el objeto de la mochila del jugador
                P.removeItem(PersoObj.guid)
                //Se quita el objeto del mundo
                World.world.removeGameObject(PersoObj.guid)
                //Se añade la cantidad a el objeto en el cofre
                TrunkObj.quantity = (TrunkObj.quantity
                        + PersoObj.quantity)
                //se envía el añadido al cofre de el objeto
                str = ("O+" + TrunkObj.guid + "|" + TrunkObj.quantity
                        + "|" + TrunkObj.template.id + "|"
                        + TrunkObj.parseStatsString())
                //se envía la eliminación de el objeto de la mochila al jugador
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(P, guid)
            } else
            //Si quedaba de objetos
            {
                //se modifica la cantidad de objetos de la mochila
                PersoObj.quantity = newQua
                TrunkObj.quantity = TrunkObj.quantity + qua
                str = ("O+" + TrunkObj.guid + "|" + TrunkObj.quantity
                        + "|" + TrunkObj.template.id + "|"
                        + TrunkObj.parseStatsString())
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, PersoObj)
            }
        }

        for (perso in P.curMap!!.players)
            if (perso.exchangeAction != null && perso.exchangeAction!!.type == ExchangeAction.IN_TRUNK && id == (perso.exchangeAction!!.value as Trunk).id)
                SocketManager.GAME_SEND_EsK_PACKET(perso, str)

        SocketManager.GAME_SEND_Ow_PACKET(P)
        Database.getDynamics().trunkData.update(this)
        Database.getStatics().playerData.update(P)
    }

    fun removeFromTrunk(guid: Long, qua: Int, P: Player) {
        if (qua <= 0)
            return
        if ((P.exchangeAction!!.value as Trunk).id != id)
            return
        val TrunkObj = World.world.getGameObject(guid) ?: return
        //Si el jugador no ha el objeto en su cofre

        if (this.`object`[guid] == null)
            return

        var PersoObj = P.getSimilarItem(TrunkObj)
        var str = ""
        val newQua = TrunkObj.quantity - qua
        if (PersoObj == null)//Si el jugador no tenía ningún objeto similar
        {
            //Se no queda nada en el cofre
            if (newQua <= 0) {
                //Se quita el objeto del cofre

                this.`object`.remove(guid)
                //Se añade al jugador
                P.items[guid] = TrunkObj

                //Se envían los paquetes
                SocketManager.GAME_SEND_OAKO_PACKET(P, TrunkObj)
                str = "O-$guid"
            } else
            //Se queda de objetos en el cofre
            {
                //Se crea una copy de el objeto en el cofre
                PersoObj = GameObject.getCloneObjet(TrunkObj, qua)
                //Se el añade al mundo
                World.world.addGameObject(PersoObj, true)
                //Se quita X objeto del cofre
                TrunkObj.quantity = newQua
                //Se añade al jugador
                P.items[PersoObj.guid] = PersoObj

                //Se envían los paquetes
                SocketManager.GAME_SEND_OAKO_PACKET(P, PersoObj)
                str = ("O+" + TrunkObj.guid + "|" + TrunkObj.quantity
                        + "|" + TrunkObj.template.id + "|"
                        + TrunkObj.parseStatsString())
            }
        } else {
            //Se no queda nada en el cofre
            if (newQua <= 0) {
                //Se quita el objeto del cofre

                this.`object`.remove(TrunkObj.guid)

                World.world.removeGameObject(TrunkObj.guid)
                //Se Modifica la cantidad de el objeto de la mochila del jugador
                PersoObj.quantity = (PersoObj.quantity
                        + TrunkObj.quantity)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, PersoObj)
                str = "O-$guid"
            } else
            //Se queda de objetos en el cofre
            {
                //Se quita X objeto del cofre
                TrunkObj.quantity = newQua
                //Se añade X objetos al jugadores
                PersoObj.quantity = PersoObj.quantity + qua
                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, PersoObj)
                str = ("O+" + TrunkObj.guid + "|" + TrunkObj.quantity
                        + "|" + TrunkObj.template.id + "|"
                        + TrunkObj.parseStatsString())
            }
        }

        for (perso in P.curMap!!.players)
            if (perso.exchangeAction != null && perso.exchangeAction!!.type == ExchangeAction.IN_TRUNK && id == (perso.exchangeAction!!.value as Trunk).id)
                SocketManager.GAME_SEND_EsK_PACKET(perso, str)

        SocketManager.GAME_SEND_Ow_PACKET(P)
        Database.getDynamics().trunkData.update(this)
        Database.getStatics().playerData.update(P)
    }

    private fun getSimilarTrunkItem(obj: GameObject): GameObject? {
        for (`object` in this.`object`.values)
            if (World.world.conditionManager.stackIfSimilar2(`object`, obj, true))
                return `object`
        return null
    }

    fun parseTrunkObjetsToDB(): String {
        val str = StringBuilder()
        for ((_, obj) in this.`object`) {
            str.append(obj.guid).append("|")
        }
        return str.toString()
    }

    fun moveTrunkToBank(Cbank: Account) {
        for ((_, obj) in this.`object`)
            Cbank.bank.add(obj)
        this.`object`.clear()
        Database.getDynamics().trunkData.update(this)
        Database.getDynamics().bankData.update(Cbank)
    }

    companion object {
        @JvmStatic
        fun closeCode(P: Player) {
            SocketManager.GAME_SEND_KODE(P, "V")
        }

        @JvmStatic
        fun getTrunkIdByCoord(map_id: Int, cell_id: Int): Trunk? {
            for (trunk in World.world.trunks.entries)
                if (trunk.value.mapId.toInt() == map_id && trunk.value.cellId == cell_id)
                    return trunk.value
            return null
        }

        @JvmStatic
        fun lock(P: Player, packet: String) {
            val t = P.exchangeAction!!.value as? Trunk ?: return
            if (t.isTrunk(P, t)) {
                Database.getDynamics().trunkData.updateCode(P, t, packet) //Cambio el código
                t.key = packet
                closeCode(P)
            } else {
                closeCode(P)
            }
            P.exchangeAction = null
        }

        @JvmStatic
        fun open(P: Player, packet: String, isTrunk: Boolean) {//Abrir un cofre
            val t = P.exchangeAction!!.value as? Trunk ?: return
            if (packet.compareTo(t.key!!) == 0 || isTrunk)//Si es en su casa o la contraseña es correcta
            {
                t.player = P
                SocketManager.GAME_SEND_ECK_PACKET(P.gameClient, 5, "")
                SocketManager.GAME_SEND_EL_TRUNK_PACKET(P, t)
                closeCode(P)
                P.exchangeAction = ExchangeAction(ExchangeAction.IN_TRUNK, t)
            } else if (packet.compareTo(t.key!!) != 0)//Malos código
            {
                SocketManager.GAME_SEND_KODE(P, "KE")
                closeCode(P)
                P.exchangeAction = null
            }
        }

        @JvmStatic
        fun getTrunksByHouse(h: House): ArrayList<Trunk> {
            val trunks = World.world.trunks.entries.filter { trunk -> trunk.value.houseId == h.id }.map { it.value }
            return ArrayList(trunks)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

