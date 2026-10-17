package game.handler

import `object`.GameObject
import client.Player
import common.SocketManager
import database.Database
import game.GameClient
import game.world.World
import java.util.*
import kernel.Constant
import kernel.Logging
import org.slf4j.LoggerFactory
import client.addObjet
import client.removeItem

private val log = LoggerFactory.getLogger("game.handler.ObjectPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class ObjectPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    private fun LinkItem(packet: String, player: Player?) {
        if(player == null)return
        val `object` = World.world.getGameObject((packet.substring(2)).toLong())
        if(`object` == null) {
            return
        }

        if(!`object`.isAttach()){
            `object`.attachToPlayer(player)
            SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha sido vinculado!",Constant.COULEUR_INFO)
        }
        else{
            `object`.dettachToPlayer(player)
            SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha sido desvinculado!",Constant.COULEUR_INFO)
        }


    }

    /** Fin Housse Código Paquete **/
    /**
     * Objeto Paquete *
     */
    fun parseObjectPacket(packet: String) {
        // Upstream 1.8.102 (GameClient.java:8537-8544): legacy isAway() deliberately does not expose the
        // busy flag. Protect this workflow explicitly before equip/drop/feed/appearance mutations.
        val runicAction = this.player?.exchangeAction
        if (runicAction != null && runicAction.type == game.action.ExchangeAction.RUNE_SHIELD_FEEDING && packet[1] != 'r') {
            this.player?.sendMessage("Fermez l’amélioration runique avant de modifier l’inventaire.")
            return
        }
        when (packet[1]) {
            'd' -> {
                destroyObject(packet)
            }
            'D' -> {
                dropObject(packet)
            }
            'M' -> {
                client.movementObject(packet)
            }
            'm' -> {
                client.MorphItemDiscard(packet, this.player)
            }
            'l' -> {
                LinkItem(packet, this.player)
            }
            'U' -> {
                useObject(packet)
            }
            'S' -> {
                quickSendObject(packet)
            }
            'x' -> {
                dissociateObvi(packet)
            }
            'f' -> {
                feedObvi(packet)
            }
            's' -> {
                setSkinObvi(packet)
            }
            'r' -> {
                // 1.43.7 : inventory shortcut bar (OrA<pos>;<objId>, OrM<oldPos>;<newPos>, OrR<pos>).
                inventoryShortcut(packet)
            }
        }
    }

    private fun inventoryShortcut(packet: String) {
        val player = this.player ?: return
        if (player == null || packet.length < 3 || packet.length > 80) return
        val sub = packet[2]
        val data = packet.substring(3)
        try {
            when (sub) {
                'A' -> {
                    // Client envoie OrA<position>;<objectGUID> (le GUID dans l'inventaire du joueur).
                    // L'echo doit être OrA<position>;<templateID>;<compressedEffects> car le client construit
                    // un InventoryShortcutItem(nGenericID=templateID, nPosition, sEffects=compressedEffects).
                    val parts = java.util.regex.Pattern.compile(";").split(data)
                    if (parts.size < 2) return
                    val position = (parts[0]).toInt()
                    val objectGuid = (parts[1]).toLong()
                    if (position < 1 || position > 30) return
                    if (objectGuid >= -10 && objectGuid <= -1) {
                        val setSlot = (-objectGuid - 1)
                        if (World.world.getSetByPersoIDandNB(player.getId(), (setSlot).toInt()) == null) return
                        player.getInventoryShortcuts().put(position, objectGuid)
                        Database.getStatics().playerData.updateInventoryShortcuts(player)
                        client.send("OrA" + position + ";" + objectGuid + ";QS")
                        return
                    }
                    val obj = player.getItems().get(objectGuid)
                    if (obj == null) return
                    val templateId = obj.getTemplate().getId()
                    val effects = obj.parseStatsString()
                    player.getInventoryShortcuts().put(position, objectGuid)
                    Database.getStatics().playerData.updateInventoryShortcuts(player)
                    client.send("OrA" + position + ";" + templateId + ";" + effects)
                }
                'M' -> {
                    // OrM<oldPos>;<newPos> → remove old, add new avec même objet
                    val parts = java.util.regex.Pattern.compile(";").split(data)
                    if (parts.size < 2) return
                    val oldPos = (parts[0]).toInt()
                    val newPos = (parts[1]).toInt()
                    if (oldPos < 1 || oldPos > 30 || newPos < 1 || newPos > 30 || oldPos == newPos) return
                    val objectGuid = player.getInventoryShortcuts().remove(oldPos)
                    if (objectGuid == null) return
                    player.getInventoryShortcuts().put(newPos, objectGuid)
                    Database.getStatics().playerData.updateInventoryShortcuts(player)
                    client.send("OrR" + oldPos)
                    if (objectGuid >= -10 && objectGuid <= -1) {
                        client.send("OrA" + newPos + ";" + objectGuid + ";QS")
                        return
                    }
                    val obj = player.getItems().get(objectGuid)
                    if (obj != null) {
                        client.send("OrA" + newPos + ";" + obj.getTemplate().getId() + ";" + obj.parseStatsString())
                    }
                }
                'R' -> {
                    // OrR<posición> → confirm with OrR<posición>
                    val position = (data).toInt()
                    if (position < 1 || position > 30) return
                    player.getInventoryShortcuts().remove(position)
                    Database.getStatics().playerData.updateInventoryShortcuts(player)
                    client.send("OrR" + position)
                }
            }
        } catch (e: Exception) {
            log.error("Error en inventoryShortcut", e)
        }
    }

    private fun destroyObject(packet: String) {
        if(feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player,packet)){this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila.");return;}

        val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        try {
            val guid = (infos[0]).toLong()
            var qua = 1
            try {
                qua = (infos[1])!!.toInt()
            } catch (e: Exception) {
                log.error("Error en destroyObject", e)
            }
            val player = this.player!!
            val obj = player.getItems()[guid]
            if (obj == null || !player.hasItemGuid(guid) || qua <= 0 || player.getFight() != null || player.isAway()) {
                //SocketManager.GAME_SEND_DELETE_OBJECT_FAILED_PACKET(this)
                return
            }
            if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                return
            if (qua > obj.getQuantity())
                qua = obj.getQuantity()
            val newQua = obj.getQuantity() - qua
            if (newQua <= 0) {
                player.removeItem(guid)
                World.world.removeGameObject(guid)
                Database.getStatics().objectData.delete(guid)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, guid)
            } else {
                obj.setQuantity(newQua)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, obj)
            }
            SocketManager.GAME_SEND_STATS_PACKET(player)
            SocketManager.GAME_SEND_Ow_PACKET(player)
        } catch (e: Exception) {
            log.error("Error en destroyObject", e)
            SocketManager.GAME_SEND_DELETE_OBJECT_FAILED_PACKET(client)
        }
    
    }

    private fun dropObject(packet: String) {
        if(feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player,packet)){this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila.");return;}

        val player = this.player!!
        if (player.getExchangeAction() != null) return
        var guid: Long = -1
        var qua = -1
        try {
            guid = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toLong()
            qua = java.util.regex.Pattern.compile("\\|").split(packet)[1].toInt()
        } catch (e: Exception) {
            log.error("Error en dropObject", e)
        }
        if (guid == -1.toLong() || qua <= 0 || (!player.hasItemGuid(guid))|| player.getFight() != null || player.isAway())
            return
        val obj = (player.getItems()[guid])!!
        if(obj.isAttach()) return
        val cellPosition = Constant.getNearestCellIdUnused(player)
        if (cellPosition < 0) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1145")
            return
        }
        if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED) {
            obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, obj)
            if (obj.getPosition() == Constant.ITEM_POS_ARME || obj.getPosition() == Constant.ITEM_POS_COIFFE || obj.getPosition() == Constant.ITEM_POS_FAMILIER || obj.getPosition() == Constant.ITEM_POS_CAPE || obj.getPosition() == Constant.ITEM_POS_BOUCLIER || obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
                SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player)
        }
        if (qua >= obj.getQuantity()) {
            player.removeItem(guid)
            player.getCurMap().getCase(cellPosition)!!.addDroppedItem(obj)
            obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, guid)
        } else {
            obj.setQuantity(obj.getQuantity() - qua)
            val obj2 = GameObject.getCloneObjet(obj, qua)
            obj2.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            player.getCurMap().getCase(cellPosition)!!.addDroppedItem(obj2)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, obj)
        }
        if (Logging.USE_LOG)
            Logging.getInstance().write("Object", "Dropping : " + player.getName() + " ha tirado [" + obj.getTemplate().getId() + "@" + obj.getGuid() + ";" + qua + "]")
        SocketManager.GAME_SEND_Ow_PACKET(player)
        SocketManager.GAME_SEND_GDO_PACKET_TO_MAP(player.getCurMap(), '+', player.getCurMap().getCase(cellPosition)!!.getId(), obj.getTemplate().getId(), 0)
        SocketManager.GAME_SEND_STATS_PACKET(player)
    }

    private fun quickSendObject(packet: String) {
        if(Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277){
            player!!.sendMessage("Imposible transferir un objeto al Gladiatrool")
            return
        }

        val player = this.player!!
        if(!player.isOnline())
            return

        var guid = -1L
        var targetGuid = -1
        var quantity = 1
        try {
            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            guid = (infos[0]).toLong()
            try {
                quantity = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }
            try {
                targetGuid = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }


            val toSend = World.world.getGameObject(guid)
            val receiver = World.world.getPlayer(targetGuid)
            if(!player.getParty()!!.getPlayers().contains(receiver)){
                player.sendMessage(receiver!!.getName()+ " no forma parte de tu grupo")
                return
            }

            if(!player.getAccount().currentIp.toString().equals(receiver!!.getAccount().currentIp.toString(), ignoreCase = true)){
                player.sendMessage(receiver.getName()+ " no está conectado con la misma IP")
                return
            }

            if(toSend!=null && toSend.getQuantity() >= quantity && receiver != null && receiver.isOnline()) {
                if(toSend.getPosition() == -1)
                    this.sendObject(toSend,quantity,receiver)
                else
                    return
            }
            else{
                return
            }

            SocketManager.GAME_SEND_Im_PACKET(player, "022;" + quantity + "~" + toSend.getTemplate().getId())
            if(receiver != null && receiver.isOnline())
                SocketManager.GAME_SEND_Im_PACKET(receiver, "021;" + quantity + "~" + toSend.getTemplate().getId())
        } catch (e: Exception) {
            log.error("Error en quickSendObject", e)
            return
        }
    }

    fun sendObject(`object`: GameObject, Quantity: Int, player: Player) {
        if(`object` == null) return
        if ((`object`.getQuantity() - Quantity) < 1) {
            this.player!!.removeItem(`object`.getGuid())
            var qty = `object`.getQuantity()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, `object`.getGuid())
            if (!player.addObjet(`object`, true)) World.world.removeGameObject(`object`.getGuid())
        } else {
            `object`.setQuantity(`object`.getQuantity() - Quantity)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET((this.player)!!, `object`)
            val newObj = GameObject.getCloneObjet(`object`, Quantity)
            if (player.addObjet(newObj, true)) World.world.addGameObject(newObj, true)
        }
    }

    fun useObject(packet: String) {
        if(Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277){
            player!!.sendMessage("Imposible usar un objeto en el Gladiatrool")
            return
        }
        var guid = -1L
        var targetGuid = -1
        var cellID = -1
        var target: Player? = null
        var quantity = 1
        try {
            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            guid = (infos[0]).toLong()
            try {
                targetGuid = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }
            try {
                cellID = (infos[2]).toShort().toInt()
            } catch (e: Exception) {
                // ok
            }
            try {
                quantity = if (infos.size > 3) (infos[3]).toInt() else 1
            } catch (e: Exception) {
                // ok
            }
        } catch (e: Exception) {
            log.error("Error en useObject", e)
            return
        }
        //Si el jugador no ha el objeto
        if (World.world.getPlayer(targetGuid) != null)
            target = World.world.getPlayer(targetGuid)
        if (!this.player!!.hasItemGuid(guid) || this.player!!.isAway())
            return
        if (target != null && target.isAway())
            return
        val player = this.player!!
        val obj = player.getItems()[guid]
        if (obj == null)
            return
        val T = obj.getTemplate()
        if (T.getLevel() > player.getLevel() || (!obj.getTemplate().getConditions().equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this.player, obj.getTemplate().getConditions()))) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "119|43")
            return
        }

        if (feature.runeshield.RuneShieldSystem.isRuneShield(T)) { feature.runeshield.RuneShieldFeedingSession.open(player, obj); return } // Upstream 1.8.102 (GameClient.java:9361).
        if(feature.frigost.quests.FrigostQuestRuntime.useCompanion(player,obj,target,quantity))return
        if (feature.frigost.quests.QuestCosmetics.use(player, obj, target, quantity)) return
        if(feature.frigost.quests.QuestBooks.use(this.player,obj,target))return
        if(feature.frigost.quests.QuestFoods.use(this.player,obj,target,cellID,quantity))return
        if(feature.frigost.quests.QuestTravels.use(this.player,obj,target,quantity))return
        T.applyAction(player, target, guid, (cellID).toShort(),quantity)
        if (T.getType() == Constant.ITEM_TYPE_PAIN || T.getType() == Constant.ITEM_TYPE_VIANDE_COMESTIBLE) {
            if (target != null)
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(target.getCurMap(), (target.getId()).toLong(), 17)
            else
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(player.getCurMap(), (player.getId()).toLong(), 17)
        } else if (T.getType() == Constant.ITEM_TYPE_BIERE) {
            if (target != null)
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(target.getCurMap(), (target.getId()).toLong(), 18)
            else
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(player.getCurMap(), (player.getId()).toLong(), 18)
        }
    }

    private fun dissociateObvi(packet: String) {
        var guid = -1L
        var pos = -1
        try {
            guid = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toLong()
            pos = java.util.regex.Pattern.compile("\\|").split(packet)[1].toInt()
        } catch (e: Exception) {
            log.error("Error en dissociateObvi", e)
            return
        }
        if ((guid == -1L) || (!this.player!!.hasItemGuid(guid)))
            return
        val player = this.player!!
        val obj = player.getItems()[guid]
        var idOBVI = Database.getStatics().obvejivanData.getAndDelete((obj)!!, true)
        if (idOBVI == -1) {
            when ((obj.getTemplate().getType()).toInt()) {
                1 -> {
                    idOBVI = 9255
                }
                9 -> {
                    idOBVI = 9256
                }
                16 -> {
                    idOBVI = 9234
                }
                17 -> {
                    idOBVI = 9233
                }
                else -> {
                    SocketManager.GAME_SEND_MESSAGE(player, "Error de obvijevan número: 4. Avisanos si el problema es grave.", "000000")
                    return
                }
            }
        }
        val t = (World.world.getObjTemplate(idOBVI))!!
        val obV = t.createNewItem(1, true,0)
        val obviStats = obj.getObvijevanStatsOnly()
        if (obviStats.equals("")) {
            SocketManager.GAME_SEND_MESSAGE(player, "Error de obvijevan número: 3. Avisanos si el problema es grave.", "000000")
            return
        }
        obV!!.clearStats()
        obV.refreshStatsObjet(obviStats)
        if (player.addObjet(obV, true))
            World.world.addGameObject(obV, true)
        obj.removeAllObvijevanStats()
        SocketManager.send(player, obj.obvijevanOCO_Packet(pos))
        SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player)
        Database.getStatics().playerData.update(player)
    }

    private fun feedObvi(packet: String) {
        var guid = -1L
        var pos = -1
        var victime = -1L
        try {
            guid = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toLong()
            pos = java.util.regex.Pattern.compile("\\|").split(packet)[1].toInt()
            victime = java.util.regex.Pattern.compile("\\|").split(packet)[2].toLong()
        } catch (e: Exception) {
            log.error("Error en feedObvi", e)
            return
        }

        if (guid == -1L || victime == -1L || guid == victime || !this.player!!.hasItemGuid(guid) || !this.player!!.hasItemGuid(victime)) {
            return
        }

        val player = this.player!!
        val obj = player.getItems()[guid]
        val objVictime = player.getItems().get(victime)
        if (obj == null || objVictime == null) {
            return
        }

        // La nourriture no es consommée que después validación effective de la progression.
        if (!obj.obvijevanNourir(objVictime)) {
            SocketManager.GAME_SEND_MESSAGE(player, "Este objeto no puede hacer progresar a este objeto vivo.")
            return
        }

        val oldQuantity = objVictime.getQuantity()
        player.removeItem(objVictime.getGuid(), 1, true, true)
        if (oldQuantity <= 1){
            Database.getStatics().objectData.delete(objVictime.getGuid())
        }

        SocketManager.send(player, obj.obvijevanOCO_Packet(pos))
        Database.getStatics().playerData.update(player)
    }

    private fun setSkinObvi(packet: String) {
        var guid = -1L
        var pos = -1
        var `val` = -1
        try {
            if(packet==null||packet.length>64||!packet.matches(Regex("Os[0-9]{1,19}\\|(?:-1|[0-9]{1,3})\\|[0-9]{1,2}")))return
            val fields =java.util.regex.Pattern.compile("\\|").split(packet.substring(2), -1)
            guid = (fields[0]).toLong()
            pos = (fields[1]).toInt()
            `val` = (fields[2]).toInt()
        } catch (e: NumberFormatException) {
            return
        }
        if (guid <= 0 || this.player == null || !this.player!!.hasItemGuid(guid))
            return
        val obj = World.world.getGameObject(guid)
        if(obj==null||obj.getPosition()!=pos)return
        // Upstream 1.8.102 (GameClient.java:9488-9493).
        if (feature.runeshield.RuneShieldSystem.isRuneShield(obj.getTemplate())) {
            val skinOwner = this.player ?: return
            try { feature.runeshield.RuneShieldSystem.chooseSkin(skinOwner, obj, `val`) }
            catch (uncertain: feature.runeshield.RuneShieldCommitUncertainException) { skinOwner.sendMessage("Apparence SQL non confirmée : objet protégé, contactez le staff sans relancer.") }
            catch (refused: IllegalArgumentException) { skinOwner.sendMessage(refused.message ?: "") }
            return
        }
        if ((`val` >= 21) || (`val` <= 0))
            return
        obj.setObvijevanLook(`val`)
        obj.obvijevanChangeStat(972, `val`)
        val player = this.player!!
        SocketManager.send(player, obj.obvijevanOCO_Packet(pos))
        if (pos != -1)
            SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player)
    }
}
