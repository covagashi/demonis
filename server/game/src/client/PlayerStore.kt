package client

import `object`.GameObject
import common.SocketManager
import database.Database
import game.GameServer
import game.world.World
import java.util.*
import kernel.Constant

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.parseToMerchant(): String {
    val str = StringBuilder()
    str.append(curCell!!.getId()).append(";")
    str.append(_orientation).append(";")
    str.append("0").append(";")
    str.append(this.getId()).append(";")
    str.append(this.getName()).append(";")
    str.append("-5").append(";") //Merchant identificar
    str.append(gfxId).append("^").append(_size).append(";")
    var color1 = this.getColor1()
    var color2 = this.getColor2()
    var color3 = this.getColor3()
    if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
            color1 = 16342021
            color2 = 16342021
            color3 = 16342021
        }
    str.append(if (color1 == -1) "-1" else java.lang.Integer.toHexString(color1)).append(";")
    str.append(if (color2 == -1) "-1" else java.lang.Integer.toHexString(color2)).append(";")
    str.append(if (color3 == -1) "-1" else java.lang.Integer.toHexString(color3)).append(";")
    str.append(getGMStuffString()).append(";") //acessories
    str.append(if (_guildMember != null) _guildMember!!.guild.name else "").append(";") //guildName
    str.append(if (_guildMember != null) _guildMember!!.guild.emblem else "").append(";") //emblem
    str.append("0;") //offlineType
    return str.toString()
}

fun Player.getStoreItemsIDSplitByChar(splitter: String): String {
    val str = StringBuilder()
    if (_storeItems.isEmpty())
        return ""
    for (entry in _storeItems.keys) {
        if (str.length != 0)
            str.append(splitter)
        str.append(entry)
    }
    return str.toString()
}

fun Player.parseStoreItemsList(): String {
    val list = StringBuilder()
    if (_storeItems.isEmpty())
        return ""
    for (obj in _storeItems.entries) {
        val O = World.world.getGameObject(obj.key)
        if (O == null)
            continue
        //O.getPoidOfBaseItem(O.getPlayerId())
        list.append(O.getGuid()).append(";").append(O.getQuantity()).append(";").append(O.getTemplate().getId()).append(";").append(O.parseStatsString()).append(";").append(obj.value).append(";").append(O.getRarity()).append("|")
    }

    return if (list.length > 0) list.toString().substring(0, list.length - 1) else list.toString()
}

fun Player.parseStoreItemsListPods(): Int {
    if (_storeItems.isEmpty())
        return 0
    var total = 0
    for (obj in _storeItems.entries) {
        val O = World.world.getGameObject(obj.key)
        if (O != null) {
            val qua = O.getQuantity()
            val poidBase1 = O.getTemplate().getPod() * qua
            total += poidBase1
        }
    }
    return total
}

fun Player.parseStoreItemstoBD(): String {
    val str = StringBuilder()
    for (_storeObjets in _storeItems.entries) {
        str.append(_storeObjets.key).append(",").append(_storeObjets.value).append("|")
    }

    return str.toString()
}

fun Player.addInStore(ObjID: Long, price: Int, qua: Int) {
    val PersoObj = World.world.getGameObject(ObjID)
    //Si el jugador no ha el objeto en su mochila ...
    if(PersoObj!!.isAttach()) return
    if (_storeItems.get(ObjID) != null) {
            _storeItems.remove(ObjID)
            _storeItems.put(ObjID, price)
            SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
            return
    }

    if (objects.get(ObjID) == null) {
        GameServer.a("Sin objeto " + ObjID)
        return
    }

    //Si es un objeto equipado ...
    if (PersoObj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
        return

    var SimilarObj = getSimilarStoreItem(PersoObj)
    val newQua = PersoObj.getQuantity() - qua
    if (SimilarObj == null)//Si no y de objeto del mismo Template
    {
        //Se no queda objeto en la mochila
        if (newQua <= 0) {
            //Se quita el objeto de la mochila del jugador
            removeItem(PersoObj.getGuid())
            //Se pone el objeto de la mochila en el store, con la mismo cantidad
            _storeItems.put(PersoObj.getGuid(), price)
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, PersoObj.getGuid())
            SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
        } else
        //Se queda de objetos al jugador
        {
            //se modifica la cantidad de objetos de la mochila
            PersoObj.setQuantity(newQua)
            //Se añade el objeto a la banco y al mundo
            SimilarObj = GameObject.getCloneObjet(PersoObj, qua)
            World.world.addGameObject(SimilarObj, true)
            _storeItems.put(SimilarObj.getGuid(), price)
            //Envía de paquetes
            SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
        }
    } else
    // Se había un objeto del mismo template
    {
        //Se no queda objeto en la mochila
        if (newQua <= 0) {
            //Se quita el objeto de la mochila del jugador
            removeItem(PersoObj.getGuid())
            //Se quita el objeto del mundo
            World.world.removeGameObject(PersoObj.getGuid())
            //Se añade la cantidad a el objeto en banco
            SimilarObj.setQuantity(SimilarObj.getQuantity() + PersoObj.getQuantity())
            _storeItems.remove(SimilarObj.getGuid())
            _storeItems.put(SimilarObj.getGuid(), price)
            //se envía el añadido a la banco de el objeto
            SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
            //se envía la eliminación de el objeto de la mochila al jugador
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, PersoObj.getGuid())
        } else
        //Si quedaba de objetos
        {
            //se modifica la cantidad de objetos de la mochila
            PersoObj.setQuantity(newQua)
            SimilarObj.setQuantity(SimilarObj.getQuantity() + qua)
            _storeItems.remove(SimilarObj.getGuid())
            _storeItems.put(SimilarObj.getGuid(), price)
            SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
        }
    }
    SocketManager.GAME_SEND_Ow_PACKET(this)
    Database.getStatics().playerData.update(this)
}

private fun Player.getSimilarStoreItem(exGameObject: GameObject): GameObject? {
    for (id in _storeItems.keys) {
        val gameObject = World.world.getGameObject(id)
        if (World.world.getConditionManager().stackIfSimilar2(gameObject!!, exGameObject, true))
            return gameObject
    }

    return null
}

fun Player.removeFromStore(guid: Long, qua: Int) {
    val SimilarObj = World.world.getGameObject(guid)
    //Si el jugador no ha el objeto en su store ...
    if (_storeItems.get(guid) == null) {
        GameServer.a("Sin objeto "+ guid + " de " + this.getName())
        return
    }

    val PersoObj = getSimilarItem(SimilarObj!!)
    val newQua = SimilarObj.getQuantity() - qua
    if (PersoObj == null)//Si el jugador no tenía ningún objeto similar
    {
        //Se no queda nada en store
        if (newQua <= 0) {
            //Se quita el objeto del store
            _storeItems.remove(guid.toLong())
            //Se añade al jugador
            objects.put(guid, SimilarObj)
            //Se envían los paquetes
            SocketManager.GAME_SEND_OAKO_PACKET(this, SimilarObj)
            SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
        }
    } else {
        //Se no queda nada en store
        if (newQua <= 0) {
            //Se quita el objeto de la banco
            _storeItems.remove(SimilarObj.getGuid())
            World.world.removeGameObject(SimilarObj.getGuid())
            //Se Modifica la cantidad de el objeto de la mochila del jugador
            PersoObj.setQuantity(PersoObj.getQuantity() + SimilarObj.getQuantity())
            //Se envían los paquetes
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
            SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
        }
    }
    SocketManager.GAME_SEND_Ow_PACKET(this)
    Database.getStatics().playerData.update(this)
}

//endregion
fun Player.storeAllBuy(): Int {
    var total = 0
    for (value in _storeItems.entries) {
        val O = World.world.getGameObject(value.key)
        val multiple = O!!.getQuantity()
        val add = value.value * multiple
        total += add
    }

    return total
}
