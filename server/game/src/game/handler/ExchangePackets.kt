package game.handler

import `object`.GameObject
import `object`.entity.Fragment
import `object`.entity.SoulStone
import area.map.entity.Trunk
import client.Account
import client.Player
import common.Formulas
import common.PathFinding
import common.SocketManager
import database.Database
import entity.Collector
import entity.exchange.CraftSecure
import entity.exchange.Exchange
import entity.exchange.PlayerExchange
import entity.mount.Mount
import fight.spells.EffectConstant
import game.GameClient
import game.GameClient.Companion.leaveExchange
import game.action.ExchangeAction
import game.world.World
import hdv.Hdv
import hdv.HdvEntry
import java.util.*
import java.util.concurrent.TimeUnit
import job.DemonisJobs
import job.JobAction
import job.JobConstant
import job.maging.BreakingObject
import job.maging.Rune
import kernel.Boutique
import kernel.Config
import kernel.Constant
import kernel.Logging
import kernel.Main
import org.apache.commons.lang3.ArrayUtils
import org.slf4j.LoggerFactory
import util.TimerWaiter
import client.addInBank
import client.removeFromBank
import client.setBankKamas
import client.addInStore
import client.parseStoreItemsList
import client.removeFromStore
import client.storeAllBuy
import client.toogleOnMount
import client.getJobs
import client.getMetierBySkill
import client.startActionOnCell
import client.addKamas
import client.addObject
import client.addObjet
import client.deleteItem
import client.getObjetByPos
import client.hasItemTemplate
import client.removeByTemplateID
import client.removeItem
import client.sellItem
import client.refreshStats
import client.getGMStuffString
import client.DialogTimer

private val log = LoggerFactory.getLogger("game.handler.ExchangePackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class ExchangePackets(private val client: GameClient) {
    private var account: Account? get() = client.account; set(v) { client.account = v }
    private var hdvBrowseCategory: Int = 0
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Document Paquete **/
    /**
     * Exchange Paquete *
     */
    @Synchronized
        fun parseExchangePacket(packet: String) {
        val player = this.player ?: return
        if (player.isDead().toInt() == 1)
            return
        when (packet[1]) {
            'A' -> {
                accept()
            }
            'B' -> {
                buy(packet)
            }
            'H' -> {
                bigStore(packet)
            }
            'K' -> {
                ready()
            }
            'L' -> {
                replayCraft()
            }
            'M' -> {
                //ready()
                movementItemOrKamas(packet)
            }
            'P' -> {
                movementItemOrKamasDons(packet.substring(2))
            }
            'q' -> {
                askOfflineExchange()
            }
            'Q' -> {
                offlineExchange()
            }
            'r' -> {
                putInInventory(packet)
            }
            'f' -> {
                putInMountPark(packet)
            }
            'R' -> {
                request(packet)
            }
            'S' -> {
                sell(packet)
            }
            'J' -> {
                bookOfArtisant(packet)
            }
            'W' -> {
                setPublicMode(packet)
            }
            'V' -> {
                leaveExchange(player)
            }
        }
    }

    private fun accept() {
        val player = this.player ?: return
        var checkExchangeAction = player.getExchangeAction()
        if (Main.INSTANCE.tradeAsBlocked || player.isDead().toInt() == 1 || checkExchangeAction == null || !(checkExchangeAction.value is Integer) || (checkExchangeAction.type != ExchangeAction.TRADING_WITH_PLAYER && checkExchangeAction.type != ExchangeAction.CRAFTING_SECURE_WITH))
            return

        val exchangeAction = player.getExchangeAction() as ExchangeAction<Int>
        val target = World.world.getPlayer((exchangeAction.value).toInt())
        if (target == null) return
        checkExchangeAction = target.getExchangeAction()
        if (target.isDead().toInt() == 1 || checkExchangeAction == null || !(checkExchangeAction.value is Integer) || (checkExchangeAction.type != ExchangeAction.TRADING_WITH_PLAYER && checkExchangeAction.type != ExchangeAction.CRAFTING_SECURE_WITH))
            return

        val type = player.getIsCraftingType().get(0)
        when ((type).toInt()) {
            1 -> {
                SocketManager.GAME_SEND_EXCHANGE_CONFIRM_OK(client, 1)
                SocketManager.GAME_SEND_EXCHANGE_CONFIRM_OK(target.getGameClient(), 1)
                val exchange = PlayerExchange(target, player)
                val newExchangeAction: ExchangeAction<*> = ExchangeAction(ExchangeAction.TRADING_WITH_PLAYER, exchange)
                player.setExchangeAction(newExchangeAction)
                target.setExchangeAction(newExchangeAction)
                player.getIsCraftingType().clear()
                target.getIsCraftingType().clear()
            }
            12, 13 -> {
                val player1 = if (target.getIsCraftingType().get(0) == 12) target else this.player
                val player2 = if (target.getIsCraftingType().get(0) == 13) target else this.player
                val craftSecure = CraftSecure((player1)!!, (player2)!!)
                SocketManager.GAME_SEND_ECK_PACKET(client, type,(craftSecure.maxCase).toString()+ ";" + player.getIsCraftingType().get(1))
                SocketManager.GAME_SEND_ECK_PACKET(target.getGameClient(), target.getIsCraftingType().get(0),(craftSecure.maxCase).toString()+ ";" + player.getIsCraftingType().get(1))
                val newExchangeAction = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, craftSecure)
                player.setExchangeAction(newExchangeAction)
                target.setExchangeAction(newExchangeAction)
            }
        }
    }

    private fun buy(packet: String) {
        val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        val player = this.player ?: return
        val checkExchangeAction = player.getExchangeAction()
        if(checkExchangeAction == null || !(checkExchangeAction.value is Integer) || (checkExchangeAction.type != ExchangeAction.TRADING_WITH_OFFLINE_PLAYER && checkExchangeAction.type != ExchangeAction.TRADING_WITH_NPC && checkExchangeAction.type != ExchangeAction.TRADING_WITH_BOUTIQUE)) return
        val exchangeAction = (player.getExchangeAction() as ExchangeAction<Int>)
        if (exchangeAction.type == ExchangeAction.TRADING_WITH_OFFLINE_PLAYER) {
            val seller = World.world.getPlayer((exchangeAction.value).toInt())
            if (seller != null && seller != this.player) {
                var itemID = 0L
                var qua = 0
                var price = (0).toInt()
                try {
                    itemID = (infos[0]).toLong()
                    qua = (infos[1]).toInt()
                } catch (e: Exception) {
                    log.error("Error en buy", e)
                    return
                }

                if (!seller.getStoreItems().containsKey(itemID) || qua <= 0) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                    return
                }
                price = seller.getStoreItems().get(itemID)!! * qua
                val price2 = seller.getStoreItems().get(itemID)
                val itemStore = World.world.getGameObject(itemID)
                if (itemStore == null)
                    return
                if (price > player.getKamas())
                    return
                if (qua <= 0 || qua > 100000)
                    return
                if (qua > itemStore.getQuantity())
                    qua = itemStore.getQuantity()
                if (qua == itemStore.getQuantity()) {
                    seller.getStoreItems().remove(itemStore.getGuid())
                    player.addObjet(itemStore, true)
                } else if (itemStore.getQuantity() > qua) {
                    seller.getStoreItems().remove(itemStore.getGuid())
                    itemStore.setQuantity(itemStore.getQuantity() - qua)
                    seller.addStoreItem(itemStore.getGuid(), (price2)!!)
                    val clone = GameObject.getCloneObjet(itemStore, qua)
                    if (player.addObjet(clone, true))
                        World.world.addGameObject(clone, true)
                } else {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                    return
                }

                //elimina kamas
                player.addKamas((-price).toLong())
                //añade seller kamas
                seller.addKamas((price).toLong())
                Database.getStatics().playerData.update(seller)
                //send packets!!
                SocketManager.GAME_SEND_STATS_PACKET(player)
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(seller, player)
                SocketManager.GAME_SEND_BUY_OK_PACKET(client)
                Logging.getInstance().write("Object", "BuyModeMarchand : " + player.getName() + " : compra de " + itemStore.getTemplate().getName() + " x" + qua + " proveniente de la cuenta " + seller.getName())
                if (seller.getStoreItems().isEmpty()) {
                    if (World.world.getSeller(seller.getCurMap().getId()) != null && World.world.getSeller(seller.getCurMap().getId())!!.contains(seller.getId())) {
                        World.world.removeSeller(seller.getId(), seller.getCurMap().getId())
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(seller.getCurMap(), (seller.getId()).toLong())
                        leaveExchange(this.player!!)
                    }
                }
            }
        }
        else if( exchangeAction.type == ExchangeAction.TRADING_WITH_BOUTIQUE)
        {
            try {
                val id = (infos[0]).toInt()
                val qua = (infos[1]).toInt()

                if (qua <= 0 || qua > 100000)
                    return

                val template = World.world.getObjTemplate(id)
                if (template == null) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                    return
                }
                if ( (template.getType() == Constant.ITEM_TYPE_FAMILIER || template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE ) && qua > 1) {
                    this.player!!.sendMessage("¡Por favor compra solo una mascota cada vez!")
                    return
                }

                if (!Boutique.sells(id)) { // Sprint 42: solo apariencia (docs/donaciones.md).
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                    return
                }
                if (template.getPoints() > 0 && template.getBoutique() > 0) synchronized(this.account!!) {
                    if(player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                        val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                        player.sendMessage(mess)
                        return
                    }
                    var points = 0
                    var value = 0
                    if(Config.INSTANCE.AZURIOM) {
                        value = template.getPoints() * qua
                        points = this.account!!.webAccount!!.getPoints()
                    }
                    else {
                        value = template.getPoints() * qua
                        points = this.account!!.oldpoints
                    }

                    if (!Boutique.canAfford(points, value)) {
                        SocketManager.GAME_SEND_MESSAGE(player, "No tienes suficientes puntos para comprar este artículo, actualmente tienes " + points + "  puntos de tienda y te faltan " + (value - points) + " puntos para poder comprarlo.")
                        SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                        return
                    }
                    if(Config.INSTANCE.AZURIOM) {
                        this.account!!.webAccount!!.setPoints(points - value)
                    }
                    else{
                        this.account!!.oldpoints = points - value
                    }
                    val `object` = template.createNewItem(qua, true,3)
                    if (template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                        val mount = Mount(Constant.getMountColorByParchoTemplate(`object`!!.getTemplate().getId()), client.getPlayer().getId(), false)
                        `object`.clearStats()
                        `object`.getStats().addOneStat(995, -(mount.getId()))
                        `object`.getTxtStat().put(996, client.getPlayer().getName())
                        `object`.getTxtStat().put(997, mount.getName())
                    }
                    if (player.addObjet((`object`)!!, true)) World.world.addGameObject((`object`), true)
                    if(template.getType() == Constant.ITEM_TYPE_DOFUS || template.getType() == Constant.ITEM_TYPE_FAMILIER){
                        //`object`.attachToPlayer(this.player)
                    }

                    SocketManager.GAME_SEND_BUY_OK_PACKET(client)
                    SocketManager.GAME_SEND_STATS_PACKET(player)
                    SocketManager.GAME_SEND_Ow_PACKET(player)
                    SocketManager.GAME_SEND_MESSAGE(player, "Il te reste <b>" + (points - value) + "</b> PB tras esta compra de <b>"+value+"</b> PB !")
                    feature.donations.Donations.sendBalance(player)
                }
            } catch (e: Exception) {
                log.error("Error en buy", e)
                SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
            }
            Database.getStatics().playerData.update(client.getPlayer())
        }
        else
        {

            try {
                val id = (infos[0]).toInt()
                val qua = (infos[1]).toInt()

                if (qua <= 0 || qua > 100000)
                    return

                val template = World.world.getObjTemplate(id)
                val npc = player.getCurMap().getNpc((exchangeAction.value).toInt())
                if (template == null) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                    return
                }
                if (template.getType() == 18 && qua > 1) {
                    player.sendMessage("¡Por favor compra solo una mascota cada vez!")
                    return
                }
                if (npc == null)
                    return

                val npcTemplate = npc.template
                if (!npcTemplate.haveItem(id)) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                    return
                }

                val attachObject = (npcTemplate.informations.toInt() and 0x2) == 2
                var `object`: GameObject? = null

                if (template.getPoints() > 0 && (npcTemplate.informations.toInt() and 0x4) == 4) {
                    val account = this.account!!
                    if (!account.hasBoutiqueAccount()) {
                        player.sendMessage("No puedes usar la tienda sin una cuenta compatible.")
                        return
                    }

                    val value = template.getPoints() * qua
                    val points = (account.getBoutiquePoints())
                    if (points < value) {
                        SocketManager.GAME_SEND_MESSAGE(player, "No tienes suficientes puntos para comprar este artículo, actualmente tienes " + points + "  puntos de tienda y te faltan " + (value - points) + " puntos para poder comprarlo.")
                        SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                        return
                    }

                    account.setBoutiquePoints(points - value)
                    `object` = template.createNewItem(qua, (npcTemplate.informations.toInt() and 0x1) == 1,3)
                    if (player.addObjet((`object`)!!, true)) World.world.addGameObject((`object`), true)
                    if (attachObject) `object`.attachToPlayer(player)
                    SocketManager.GAME_SEND_BUY_OK_PACKET(client)
                    SocketManager.GAME_SEND_STATS_PACKET(player)
                    SocketManager.GAME_SEND_Ow_PACKET(player)
                    SocketManager.GAME_SEND_MESSAGE(player, "Il te reste : " + (points - value) + " puntos de tienda !")
                } else if (template.getPoints() == 0) {
                    var price = template.getPrice() * qua
                    if (price < 0) return
                    if(template.getMoney() == -1) {
                        if (player.getKamas() < price) {
                            SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                            return
                        }

                        `object` = template.createNewItem(qua, (npcTemplate.informations.toInt() and 0x1) == 1, 0)
                        player.setKamas(player.getKamas() - price)
                        if (player.addObjet((`object`)!!, true)) World.world.addGameObject((`object`), true)
                        if (attachObject) `object`.attachToPlayer(player)
                        SocketManager.GAME_SEND_BUY_OK_PACKET(client)
                        SocketManager.GAME_SEND_STATS_PACKET(player)
                        SocketManager.GAME_SEND_Ow_PACKET(player)
                    }
                    else {
                        price = template.getNewPrice() * qua
                        if (!player.hasItemTemplate(template.getMoney(),price)) {
                            SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
                            return
                        }
                        `object` = template.createNewItem(qua, (npcTemplate.informations.toInt() and 0x1) == 1, 0)
                        player.removeByTemplateID(template.getMoney(),price)
                        if (player.addObjet((`object`)!!, true)) World.world.addGameObject((`object`),true)
                        if (attachObject) `object`.attachToPlayer(player)
                        SocketManager.GAME_SEND_BUY_OK_PACKET(client)
                    }
                }

                if (`object` != null && template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                    val mount = Mount(Constant.getMountColorByParchoTemplate(`object`.getTemplate().getId()), client.getPlayer().getId(), false)
                    `object`.clearStats()
                    `object`.getStats().addOneStat(995, -(mount.getId()))
                    `object`.getTxtStat().put(996, client.getPlayer().getName())
                    `object`.getTxtStat().put(997, mount.getName())
                }
            } catch (e: Exception) {
                log.error("Error en buy", e)
                SocketManager.GAME_SEND_BUY_ERROR_PACKET(client)
            }
        }
    }

    private fun bigStore(packet: String) {
        val player = this.player ?: return
        if (player.getExchangeAction() == null || player.getExchangeAction().type != ExchangeAction.AUCTION_HOUSE_BUYING || player.getFight() != null || player.isAway())
            return
        val exchangeAction = (player.getExchangeAction() as ExchangeAction<Int>)
        var templateID: Int = 0
        when (packet[2]) {
            'B' -> {
                val info = java.util.regex.Pattern.compile("\\|").split(packet.substring(3)) //ligneID || amount || price

                var curHdv: Hdv? = null
                if(Config.INSTANCE.HDV_GLOBAL){
                    curHdv = World.world.getHdv(-1)
                }
                else{
                    curHdv = World.world.getHdv(java.lang.Math.abs(exchangeAction.value))
                }
                val ligneID = (info[0]).toInt()
                val amount = (info[1]).toByte()
                val hL = curHdv?.getLine(ligneID)
                if (hL == null) {
                    SocketManager.GAME_SEND_MESSAGE(player, "[1] Se ha producido un error al confirmar la compra. Contacta con un administrador.")
                    return
                }
                val hE = hL.doYouHave((amount).toInt(), (info[2]).toInt())
                if (hE == null) {
                    // Intervient cuando un cliente ach?te varias veces la m?me recurso.
                    // Par exemple une pyrute ? 45'000k!! trois fois. Au bout d'un moment elle monte ? 100'000k, mais le client
                    // voit toujours 45'000k. Il doit il y avoir un manque de paquet envoy?. La 4?me avait bugg?.
                    SocketManager.GAME_SEND_MESSAGE(player, "[2 - Template '" + hL.templateId + "'] Se ha producido un error al confirmar la compra. Contacta con un administrador.")
                    return
                }
                val owner = (hE.owner)
                if (owner == null) {
                    SocketManager.GAME_SEND_MESSAGE(player, "[3 - Template '" + hL.templateId + "'] Este objeto no tiene propietario. Contacta con un administrador.")
                    return
                }
                if (owner == player.getAccount().id) {
                    SocketManager.GAME_SEND_MESSAGE(player, "No puedes comprar tu propio objeto.")
                    return
                }
                if (curHdv?.buyItem(ligneID, amount, ((info[2]).toInt()), this.player) == true) {

                    SocketManager.GAME_SEND_EHm_PACKET(player, "-",(ligneID).toString()+ "") //Quita la línea
                    val remaining = curHdv?.getLine(ligneID)
                    if (remaining != null && !remaining.isEmpty)
                        SocketManager.GAME_SEND_EHm_PACKET(player, "+", remaining.parseToEHm()) //R?ajthise la línea si ella no es vacío
                    player.refreshStats()
                    SocketManager.GAME_SEND_Ow_PACKET(player)
                    SocketManager.GAME_SEND_Im_PACKET(player, "068") //Envía el mensaje "Lote achet?"
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "172") //Envía un mensaje de error de compra
                }
            }
            'l' -> run {
                templateID = (packet.substring(3)).toInt()
                if (feature.hdv.AutoHdvRules.fullSoul(hdvBrowseCategory)) {
                    val soulHdv = if (Config.INSTANCE.HDV_GLOBAL) World.world.getHdv(-1) else World.world.getHdv((this.player!!.getCurMap().getId()).toInt())
                    if(soulHdv!=null)SocketManager.GAME_SEND_EHl((this.player)!!,soulHdv.parseSouls(hdvBrowseCategory,templateID))
                    return@run
                }
                var str = ""
                if(Config.INSTANCE.HDV_GLOBAL) {
                    str = World.world.getHdv(-1)?.parseToEHl((packet.substring(3)).toInt()) ?: ""
                }
                else {
                    str = World.world.getHdv((this.player!!.getCurMap().getId()).toInt())?.parseToEHl((packet.substring(3)).toInt()) ?: ""
                }
                try {
                    if (str.isEmpty()) {
                        SocketManager.GAME_SEND_EHM_PACKET((this.player)!!, "-",(templateID).toString()+ "")
                    }
                    else {
                        SocketManager.GAME_SEND_EHl((this.player)!!, str)
                    }
                } catch (e: NullPointerException)//Si hay error, quita la plantilla de la lista en el cliente
                {
                    log.error("Error en bigStore", e)
                    SocketManager.GAME_SEND_EHM_PACKET((this.player)!!, "-", java.lang.String.valueOf(templateID) + "")
                }
            }
            'P' -> {
                templateID = (packet.substring(3)).toInt()
                // In lleno-soul categories this ID belongs to a monstruo, not un objeto.
                if (feature.hdv.AutoHdvRules.fullSoul(hdvBrowseCategory) || World.world.getObjTemplate(templateID) == null)
                    player.send("EHP"+templateID+"|0")
                else SocketManager.GAME_SEND_EHP_PACKET(player, templateID)
            }
            'T' -> {
                var categ =1
                try {
                    categ = (packet.substring(3)).toInt()
                }
                catch (e: NumberFormatException) {
                    // Handle the error appropriately
                    World.world.logger.error("Invalid input for bigStore: " + packet, e)
                    // You can also añade some fallback logic if needed
                }
                var hdvid = 0
                if(exchangeAction.value < 0)
                {
                    if(Config.INSTANCE.HDV_GLOBAL){
                        hdvid = World.world.getHdv(-1)?.hdvId ?: -1
                    }
                    else{
                        if(World.world.getHdv((player.getCurMap().getId()).toInt()) != null) {
                            hdvid = World.world.getHdv((player.getCurMap().getId()).toInt())!!.hdvId
                        }
                        else{
                            hdvid = -1
                        }
                    }
                }
                else{
                    hdvid = exchangeAction.value
                }
                var allTemplate = ""
                hdvBrowseCategory=categ
                if(Config.INSTANCE.HDV_GLOBAL) {
                    allTemplate = World.world.getHdv(-1)?.parseTemplate(categ) ?: ""
                }
                else{
                    allTemplate = World.world.getHdv((player.getCurMap().getId()).toInt())?.parseTemplate(categ) ?: ""
                }
                SocketManager.GAME_SEND_EHL_PACKET(player, categ, allTemplate)
            }
            'S' -> run {
                val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(3)) //type || templateId
                val id = (infos[1])!!.toInt()
                val category = (infos[0]).toInt()
                val searchHdv = if (Config.INSTANCE.HDV_GLOBAL) World.world.getHdv(-1) else World.world.getHdv((this.player!!.getCurMap().getId()).toInt())
                if (searchHdv == null) {
                    this.player!!.send("EHS")
                    return
                }
                val templates = searchHdv.parseTemplate(category)
                hdvBrowseCategory=category
                if (templates.isEmpty()) {
                    this.player!!.send("EHS")
                } else {
                    var templateAvailable = false
                    for (templateId in java.util.regex.Pattern.compile(";").split(templates)) {
                        if (templateId.equals(java.lang.String.valueOf(id))) {
                            templateAvailable = true
                            break
                        }
                    }

                    if (!templateAvailable) {
                        this.player!!.send("EHS")
                        return
                    }

                    this.player!!.send("EHSK")
                    // Una recherche HDV  debe réinjecter que el template elegido, no toda la catégorie.
                    SocketManager.GAME_SEND_EHL_PACKET(this.player!!, category, java.lang.String.valueOf(id))
                    if(feature.hdv.AutoHdvRules.fullSoul(category)) {
                        SocketManager.GAME_SEND_EHl(this.player!!,searchHdv.parseSouls(category,id))
                        return@run
                    }
                    SocketManager.GAME_SEND_EHP_PACKET(this.player!!, id)
                    try {
                        SocketManager.GAME_SEND_EHl(this.player!!, searchHdv, id)
                    } catch (e: NullPointerException) {
                        log.error("Error en bigStore", e)
                        SocketManager.GAME_SEND_EHM_PACKET(this.player!!, "-", java.lang.String.valueOf(id))
                    }
                }
            }
        }
    }

    private fun ready() {
        val player = this.player ?: return
        if(player.getExchangeAction() == null) return
        val exchangeAction = player.getExchangeAction()
        val value = exchangeAction.value

        // Upstream 1.8.102 (GameClient.java:3750-3752).
        if (exchangeAction.type == ExchangeAction.RUNE_SHIELD_FEEDING && value is feature.runeshield.RuneShieldFeedingSession) {
            value.apply(); return
        }

        if (exchangeAction.type == ExchangeAction.CRAFTING && value is JobAction) {
            if (((value as JobAction)).isCraft()) {
                ((value as JobAction)).startCraft(player)
            }
        }

        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_EXCHANGE && value is PlayerExchange.NpcExchange)
            ((value as PlayerExchange.NpcExchange)).toogleOK(false)
        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_PETS && value is PlayerExchange.NpcExchangePets)
            ((value as PlayerExchange.NpcExchangePets)).toogleOK(false)
        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_PETS_RESURRECTION && value is PlayerExchange.NpcRessurectPets)
            ((value as PlayerExchange.NpcRessurectPets)).toogleOK(false)
        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_SELL_STUFF && value is PlayerExchange.NpcExchangeSellItem) {
            ((value as PlayerExchange.NpcExchangeSellItem)).toogleOK(false)
            if(player.getExchangeAction() != null) {
                if(((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).getKamas(true) != 0.toLong()) {
                    ((value as PlayerExchange.NpcExchangeSellItem)).toogleOK(true)
                }
            }
        }

        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_BREAK && value is PlayerExchange.NpcBreakItem) {
            ((value as PlayerExchange.NpcBreakItem)).toogleOK(false)
            if (((value as PlayerExchange.NpcBreakItem)).getObjects().isEmpty())
                return

            // La selección completa es validada antes del primero cálculo y antes toda destruction de objeto.
            for (couple in ((value as PlayerExchange.NpcBreakItem)).getObjects()) {
                val `object` = player.getItems().get(couple.first)
                if (`object` == null || `object`.getTemplate() == null || !player.hasItemGuid((couple.first)) || couple.second == null || couple.second < 1 || `object`.getQuantity() < couple.second || `object`.getPosition() != Constant.ITEM_POS_NO_EQUIPED || `object`.isAttach() || !ArrayUtils.contains(Constant.FILTER_EQUIPEMENT, `object`.getTemplate().getType())) {
                    this.player!!.send("Ea3")
                    return
                }
            }

            val fragment = Fragment(Database.getStatics().objectData.getNextId(), "")
            for (couple in ((value as PlayerExchange.NpcBreakItem)).getObjects()) {
                val `object` = player.getItems().get(couple.first)
                if (`object` == null || couple.second < 1 || `object`.getQuantity() < (couple.second)) {
                    player.send("Ea3")
                    break
                }
                val lvl = `object`.getTemplate().getLevel()
                for (k in couple.second downTo (0 + 1)) {
                    val type = `object`.getTemplate().getType()
                    val rarity = `object`.getRarity()
                    if (type > 11 && type < 16 && type > 23 && type != 81 && type != 82)
                        continue
                    for (entry1 in `object`.getStats().getEffects().entries) {
                        val jet = entry1.value
                        for (rune in Rune.runes) {
                            if (entry1.key == rune.getCharacteristic()) {
                                if (rune.id == 1557 || rune.id == 1558 || rune.id == 7438) {
                                    val puissance = 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (5.0 / 4.0))) + ((jet - 1) / rune.weight) * (66.66 - 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (55.0 / 4.0))))
                                    var chance = (java.lang.Math.ceil(puissance)).toInt()
                                    if (chance > 66) chance = 66
                                    else if (chance <= 0) chance = 1
                                    if (Formulas.getRandomValue(1, 100) <= chance)
                                        fragment.addRune(rune.id)
                                } else {
                                    var `val` = (rune.bonus).toDouble()
                                    if (rune.id == 7451 || rune.id == 10662) `val` *= 3.0
                                    val tauxGetMin = World.world.getTauxObtentionIntermediaire(`val`, true, (`val` != 30.toDouble()))
                                    val tauxGetMax = (tauxGetMin / (2.0 / 3.0)) / 0.9
                                    var tauxMax = (java.lang.Math.ceil(tauxGetMax)).toInt()
                                    val tauxGet = (java.lang.Math.ceil(tauxGetMin)).toInt()
                                    val tauxMin = 2 * (tauxMax - tauxGet) - 2

                                    if (rune.id == 7433 || rune.id == 7434 || rune.id == 7435 || rune.id == 7441)
                                        tauxMax++
                                    if (jet < tauxMin) continue
                                    for (i in jet downTo (0 + 1) step tauxMax) {
                                        var j = 0
                                        if (i > tauxMax) j = tauxMax
                                        else j = i
                                        if (j == tauxMax) fragment.addRune(rune.id)
                                        else if (Formulas.getRandomValue(1, 100) < (100 * (tauxMax - j) / (tauxMax - tauxMin)))
                                            fragment.addRune(rune.id)
                                    }
                                }
                            }
                        }
                    }
                    if( (lvl >= 5) &&  !(`object`.parseStatsString().isEmpty())  ) {
                        //println(`object`.parseStatsString())
                        if(false){ // V1 never multiplies native NPC resale prices by rarity
                            var runeID = 0
                            var chance =0
                            when (rarity){
                                2 -> {
                                    runeID = 17202
                                    chance = 20
                                }
                                3 -> {
                                    runeID = 17203
                                    chance = 15
                                }
                                4 -> {
                                    runeID = 17204
                                    chance = 10
                                }
                                5 -> {
                                    runeID = 17205
                                    chance = 5
                                }
                                else -> {
                                }
                            }

                            if (Formulas.getRandomValue(1, 100) <= chance)
                                fragment.addRune(runeID)
                        }
                    }
                }

                if (couple.second == `object`.getQuantity()) {
                    player.deleteItem(`object`.getGuid())
                    World.world.removeGameObject(`object`.getGuid())
                    SocketManager.SEND_OR_DELETE_ITEM(client, `object`.getGuid())
                } else {
                    `object`.setQuantity(`object`.getQuantity() - (couple.second))
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, `object`)
                }
            }

            World.world.addGameObject(fragment, true)
            player.addObjet(fragment)
            SocketManager.GAME_SEND_Ec_PACKET(player, "K;8378")
            SocketManager.GAME_SEND_Ow_PACKET(player)
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(player.getCurMap(), player.getId(), "+8378")
            //this.player.startActionOnCell(this.player.getGameAction())
            ((value as PlayerExchange.NpcBreakItem)).toogleOK(true)
        }

        if ((exchangeAction.type == ExchangeAction.TRADING_WITH_PLAYER || exchangeAction.type == ExchangeAction.CRAFTING_SECURE_WITH) && value is Exchange)
            if (((value as Exchange)).toogleOk(player.getId()))
                ((value as Exchange)).apply()
        if (exchangeAction.type == ExchangeAction.BREAKING_OBJECTS && value is BreakingObject) {
            if (((value as BreakingObject)).objects.isEmpty())
                return

            val fragment = Fragment(Database.getStatics().objectData.getNextId(), "")
            for (couple in ((value as BreakingObject)).objects) {
                val `object` = player.getItems().get(couple.first)
                if (`object` == null || couple.second < 1 || `object`.getQuantity() < (couple.second)) {
                    player.send("Ea3")
                    break
                }
                val lvl = `object`.getTemplate().getLevel()
                for (k in couple.second downTo (0 + 1)) {
                    val type = `object`.getTemplate().getType()
                    val rarity = `object`.getRarity()
                    if (type > 11 && type < 16 && type > 23 && type != 81 && type != 82)
                        continue
                    for (entry1 in `object`.getStats().getEffects().entries) {
                        val jet = entry1.value
                        for (rune in Rune.runes) {
                            if (entry1.key == rune.getCharacteristic()) {
                                if (rune.id == 1557 || rune.id == 1558 || rune.id == 7438) {
                                    val puissance = 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (5.0 / 4.0))) + ((jet - 1) / rune.weight) * (66.66 - 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (55.0 / 4.0))))
                                    var chance = (java.lang.Math.ceil(puissance)).toInt()
                                    if (chance > 66) chance = 66
                                    else if (chance <= 0) chance = 1
                                    if (Formulas.getRandomValue(1, 100) <= chance)
                                        fragment.addRune(rune.id)
                                } else {
                                    var `val` = (rune.bonus).toDouble()
                                    if (rune.id == 7451 || rune.id == 10662) `val` *= 3.0
                                    val tauxGetMin = World.world.getTauxObtentionIntermediaire(`val`, true, (`val` != 30.toDouble()))
                                    val tauxGetMax = (tauxGetMin / (2.0 / 3.0)) / 0.9
                                    var tauxMax = (java.lang.Math.ceil(tauxGetMax)).toInt()
                                    val tauxGet = (java.lang.Math.ceil(tauxGetMin)).toInt()
                                    val tauxMin = 2 * (tauxMax - tauxGet) - 2

                                    if (rune.id == 7433 || rune.id == 7434 || rune.id == 7435 || rune.id == 7441)
                                        tauxMax++
                                    if (jet < tauxMin) continue
                                    for (i in jet downTo (0 + 1) step tauxMax) {
                                        var j = 0
                                        if (i > tauxMax) j = tauxMax
                                        else j = i
                                        if (j == tauxMax) fragment.addRune(rune.id)
                                        else if (Formulas.getRandomValue(1, 100) < (100 * (tauxMax - j) / (tauxMax - tauxMin)))
                                            fragment.addRune(rune.id)
                                    }
                                }
                            }
                        }
                    }
                    if( (lvl >= 5) &&  !(`object`.parseStatsString().isEmpty())  ) {
                        //println(`object`.parseStatsString())
                        if(false){ // V1 never multiplies native NPC resale prices by rarity
                            var runeID = 0
                            var chance =0
                            when (rarity){
                                2 -> {
                                    runeID = 17202
                                    chance = 20
                                }
                                3 -> {
                                    runeID = 17203
                                    chance = 15
                                }
                                4 -> {
                                    runeID = 17204
                                    chance = 10
                                }
                                5 -> {
                                    runeID = 17205
                                    chance = 5
                                }
                                else -> {
                                }
                            }

                            if (Formulas.getRandomValue(1, 100) <= chance)
                                fragment.addRune(runeID)
                        }
                    }
                }

                if (couple.second == `object`.getQuantity()) {
                    player.deleteItem(`object`.getGuid())
                    World.world.removeGameObject(`object`.getGuid())
                    SocketManager.SEND_OR_DELETE_ITEM(client, `object`.getGuid())
                } else {
                    `object`.setQuantity(`object`.getQuantity() - (couple.second))
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, `object`)
                }
            }

            World.world.addGameObject(fragment, true)
            player.addObjet(fragment)
            SocketManager.GAME_SEND_Ec_PACKET(player, "K;8378")
            SocketManager.GAME_SEND_Ow_PACKET(player)
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(player.getCurMap(), player.getId(), "+8378")
            player.startActionOnCell(player.getGameAction())
            ((value as BreakingObject)).objects.clear()
        }
    }

    private fun replayCraft() {
        val player = this.player ?: return
        if (player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.CRAFTING)
            if (((player.getExchangeAction().value as JobAction)).getJobCraft() == null)
                ((player.getExchangeAction().value as JobAction)).putLastCraftIngredients()
    }

    @Synchronized
        private fun movementItemOrKamas(packet: String) {
        var packet = packet
        if(feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player,packet)){this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila.");return;}



        val player = this.player!!
        if(player.getExchangeAction() == null) return
        if(packet.contains("NaN")) {
            player.sendMessage("Error : StartExchange : (" + player.getExchangeAction().type + ") : " + packet + "\nA enviar a un administrador.")
            return
        }

        when (player.getExchangeAction().type) {
            // Upstream 1.8.102 (GameClient.java:4024-4035).
            ExchangeAction.RUNE_SHIELD_FEEDING -> {
                val runicValue = player.getExchangeAction().value
                if (runicValue !is feature.runeshield.RuneShieldFeedingSession) return
                // One strict native move; never reinterpret malformed batches/signs.
                val runicMove = java.util.regex.Pattern.compile("EMO([+-])([1-9][0-9]{0,18})\\|([1-9][0-9]{0,5})").matcher(packet)
                if (!runicMove.matches()) { player.sendMessage("Déplacement runique invalide."); player.send("EcE"); return }
                try {
                    val runicGuid = runicMove.group(2).toLong()
                    val runicQuantity = runicMove.group(3).toInt()
                    require(runicQuantity <= 100000) { "Quantité runique invalide." }
                    runicValue.move(runicGuid, if (runicMove.group(1) == "+") runicQuantity else -runicQuantity)
                } catch (runicError: IllegalArgumentException) { player.sendMessage(runicError.message ?: ""); player.send("EcE") }
                return
            }
            ExchangeAction.TRADING_WITH_ME -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                var qua = (infos[1])!!.toInt()
                                val price = (infos[2]).toInt()
                                val obj = player.getItems()[guid]
                                if (obj == null)
                                    return
                                if (qua <= 0 || obj.isAttach())
                                    return
                                if (price <= 0)
                                    return

                                if (qua > obj.getQuantity())
                                    qua = obj.getQuantity()
                                player.addInStore(obj.getGuid(), price, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Tienda '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua < 0)
                                    return
                                if (qua > obj.getQuantity())
                                    return
                                if (qua < obj.getQuantity())
                                    qua = obj.getQuantity()
                                player.removeFromStore(obj.getGuid(), qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Tienda '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_BOUTIQUE -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                val quaInExch = ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).getQuaItem(guid, false)
                                if (!player.hasItemGuid(guid)) return
                                val obj = World.world.getGameObject(guid)
                                if (obj == null) return
                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0)
                                    return

                                ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                val qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!player.hasItemGuid(guid))
                                    return

                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).getQuaItem(guid, false))
                                    return

                                ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (player.getKamas() < numb)
                                numb = player.getKamas()
                            ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_COLLECTOR -> {
                val Collector = World.world.getCollector(((player.getExchangeAction().value as Integer).toInt()))
                if (Collector == null || Collector.inFight > 0)
                    return
                when (packet[2]) {
                    'G' -> {
                        if (packet[3] == '-') //Se quita
                        {
                            var P_Kamas = -1L
                            try {
                                P_Kamas = (packet.substring(4)).toInt().toLong()
                            } catch (e: NumberFormatException) {
                                log.error("Error en movementItemOrKamas", e)
                                World.world.logger.error("Error Intercambio CC '" + packet + "' => " + e.message)
                            }
                            if (P_Kamas < 0)
                                return
                            if (Collector.kamas >= P_Kamas) {//Faille no conocido ! :p
                                var P_Retrait = Collector.kamas - P_Kamas
                                Collector.kamas = Collector.kamas - P_Kamas
                                if (P_Retrait < 0) {
                                    P_Retrait = 0
                                    P_Kamas = Collector.kamas
                                }
                                Collector.kamas = P_Retrait
                                player.addKamas((P_Kamas).toLong())
                                SocketManager.GAME_SEND_STATS_PACKET(player)
                                SocketManager.GAME_SEND_EsK_PACKET(player, "G" + Collector.kamas)
                            }
                        }
                    }
                    'O' -> {
                        if (packet[3] == '-') //Se quita
                        {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            var guid = 0L
                            var qua = (0).toInt()
                            try {
                                guid = (infos[0]).toLong()
                                qua = (infos[1]).toInt()
                            } catch (e: NumberFormatException) {
                                // ok
                                return
                            }

                            if (guid <= 0 || qua <= 0)
                                return

                            val obj = World.world.getGameObject(guid)
                            if (obj == null)
                                return

                            if (Collector.haveObjects(guid)) {
                                Collector.removeFromCollector(player, guid, qua)
                            }
                            Collector.addLogObjects(guid, obj)
                        }
                    }
                }
                Database.getStatics().guildData.update((player.getGuild())!!)
            }
            ExchangeAction.BREAKING_OBJECTS -> {
                val breakingObject = ((player.getExchangeAction().value as BreakingObject))
                if (packet[2] == 'O') {
                    if (packet[3] == '+') {
                        if (breakingObject.objects.size >= 8)
                            return

                        val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                        try {
                            val id = (infos[0]).toLong()
                            var qua = (infos[1]).toInt()
                            if (!player.hasItemGuid(id))
                                return

                            val `object` = player.getItems().get(id)
                            if (`object` == null || `object`.isAttach())
                                return
                            if (qua < 1)
                                return
                            if (qua > `object`.getQuantity())
                                qua = `object`.getQuantity()
                            val type = `object`.getTemplate().getType()
                            if (type > 11 && type < 16 && type > 23 && type != 81 && type != 82)
                                return

                            SocketManager.SEND_EMK_MOVE_ITEM(client, 'O', "+",(id).toString()+ "|" + breakingObject.addObject(id, qua))
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio CC '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    } else if (packet[3] == '-') {
                        val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                        try {
                            val id = (infos[0]).toLong()
                            val qua = (infos[1]).toInt()
                            val `object` = World.world.getGameObject(id)
                            if (`object` == null)
                                return
                            if (qua < 1)
                                return

                            val quantity = breakingObject.removeObject(id, qua)
                            if (quantity <= 0)
                                SocketManager.SEND_EMK_MOVE_ITEM(client, 'O', "-",(id).toString()+ "")
                            else
                                SocketManager.SEND_EMK_MOVE_ITEM(client, 'O', "+",(id).toString()+ "|" + quantity)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio CC '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                } else if(packet[2] == 'R') {
                    val count = (packet.substring(3)).toInt()
                    breakingObject.count = count
                    TimerWaiter.addNext( {
                        for (i in 0 until count) {
                            if(breakingObject.isStop) break
                            try {
                                Thread.sleep(1000)
                            } catch (e: InterruptedException) {
                                log.error("Error en movementItemOrKamas", e)
                            }
                            this.player!!.send("EA" + (breakingObject.count - (i + 1)))
                            this.ready()
                        }
                        if(breakingObject.isStop) this.player!!.send("Ea2")
                        else this.player!!.send("Ea1")
                        breakingObject.isStop = false
                    }, 10, TimeUnit.MILLISECONDS)
                } else if(packet[2] == 'r') {
                    breakingObject.isStop = true
                }
            }
            ExchangeAction.IN_MOUNT -> {
                val mount = player.getMount()
                if (mount == null) return
                when (packet[2]) {
                    'O' -> {
                        var id = 0L
                        var cant = 0
                        try {
                            id = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0].toLong()
                            cant = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1].toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio DD '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                        if (id == 0L || cant <= 0)
                            return
                        if (World.world.getGameObject(id) == null) {
                            SocketManager.GAME_SEND_MESSAGE(player, "Error 1 de inventario de dragopavo : ¡el objeto no existe!")
                            return
                        }
                        when (packet[3]) {
                            '+' -> mount.addObject(id, cant, player)
                            '-' -> {
                                mount.removeObject(id, cant, player)
                            }
                            ',' -> {
                            }
                        }
                    }
                }

            }
            ExchangeAction.TRADING_WITH_NPC_EXCHANGE -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                val quaInExch = ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).getQuaItem(guid, false)
                                if (!player.hasItemGuid(guid)) return
                                val obj = player.getItems()[guid]
                                if (obj == null) return
                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                //((this.player.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).setKamas(true, kamas)
                                ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                val qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!player.hasItemGuid(guid))
                                    return

                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).getQuaItem(guid, false))
                                    return

                                //((this.player.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).setKamas(true, kamas)
                                ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (player.getKamas() < numb)
                                numb = player.getKamas()
                            ((player.getExchangeAction().value as PlayerExchange.NpcExchange)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_PETS -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                val quaInExch = ((player.getExchangeAction().value as PlayerExchange.NpcExchangePets)).getQuaItem(guid, false)
                                if (!player.hasItemGuid(guid))
                                    return
                                val obj = player.getItems()[guid]
                                if (obj == null)
                                    return

                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                ((player.getExchangeAction().value as PlayerExchange.NpcExchangePets)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Mascotas '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                val qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!player.hasItemGuid(guid))
                                    return

                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((player.getExchangeAction().value as PlayerExchange.NpcExchangePets)).getQuaItem(guid, false))
                                    return

                                ((player.getExchangeAction().value as PlayerExchange.NpcExchangePets)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Mascotas '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (numb < 0)
                                return
                            if (player.getKamas() < numb)
                                numb = player.getKamas()
                            ((player.getExchangeAction().value as PlayerExchange.NpcExchangePets)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio Mascotas '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_SELL_STUFF -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                val quaInExch = ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).getQuaItem(guid, false)
                                if (!player.hasItemGuid(guid)) return
                                val obj = player.getItems()[guid]
                                if (obj == null) return
                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                val type = (obj.getTemplate().getType())
                                if ((ArrayUtils.contains(Constant.ITEM_SUPERTYPE_CAPTURE,type))){
                                    SocketManager.GAME_SEND_MESSAGE(player,"<b>[Rachet & B(l)ank]</b> Puede que aún necesites eso, te lo dejo.")
                                    return
                                }

                                val kamasActuel =  ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).getKamas(true)
                                var kamas = ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).getKamasSwitchItem(guid, qua)
                                kamas = kamasActuel + kamas
                                ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).setKamas(true, kamas)
                                ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                val qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!player.hasItemGuid(guid))
                                    return

                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).getQuaItem(guid, false))
                                    return

                                val kamasActuel =  ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).getKamas(true)
                                var kamas = ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).getKamasSwitchItem(guid, qua)
                                if (obj.getTemplate().getBoutique() > 0)
                                    kamas = 0
                                if(kamasActuel > kamas){
                                    kamas = kamasActuel - kamas
                                }
                                else{
                                    kamas = 0
                                }
                                ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).setKamas(true, kamas)
                                ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (player.getKamas() < numb)
                                numb = player.getKamas()
                            ((player.getExchangeAction().value as PlayerExchange.NpcExchangeSellItem)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_BREAK -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                val quaInExch = ((player.getExchangeAction().value as PlayerExchange.NpcBreakItem)).getQuaItem(guid, false)
                                if (!player.hasItemGuid(guid))
                                    return
                                val obj = player.getItems()[guid]
                                if (obj == null)
                                    return

                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                val type = obj.getTemplate().getType()
                                if( ArrayUtils.contains( Constant.FILTER_EQUIPEMENT,type) && !(ArrayUtils.contains( Constant.ITEM_SUPERTYPE_CAPTURE,type) ) ){

                                }
                                else{
                                    SocketManager.GAME_SEND_MESSAGE(player,"<b>[Bris'Heur]</b> No haré nada con eso, puedes quedártelo.")
                                    return
                                }

                                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(player.getGameClient(), 'G', "",(qua).toString()+ "")
                                ((player.getExchangeAction().value as PlayerExchange.NpcBreakItem)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio kamas '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                val qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!player.hasItemGuid(guid))
                                    return

                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((player.getExchangeAction().value as PlayerExchange.NpcBreakItem)).getQuaItem(guid, false))
                                    return

                                ((player.getExchangeAction().value as PlayerExchange.NpcBreakItem)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio kamas '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (numb < 0)
                                return
                            if (player.getKamas() < numb)
                                numb = player.getKamas()
                            ((player.getExchangeAction().value as PlayerExchange.NpcBreakItem)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio kamas '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_PETS_RESURRECTION -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {

                                val guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                val quaInExch = ((player.getExchangeAction().value as PlayerExchange.NpcRessurectPets)).getQuaItem(guid, false)
                                if (!player.hasItemGuid(guid))
                                    return
                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return

                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0)
                                    return

                                ((player.getExchangeAction().value as PlayerExchange.NpcRessurectPets)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio RMascotas '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                val qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!player.hasItemGuid(guid))
                                    return

                                val obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((player.getExchangeAction().value as PlayerExchange.NpcRessurectPets)).getQuaItem(guid, false))
                                    return

                                ((player.getExchangeAction().value as PlayerExchange.NpcRessurectPets)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio RMascotas '" + packet + "' => " + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (numb < 0)
                                return
                            if (player.getKamas() < numb)
                                numb = player.getKamas()
                            ((player.getExchangeAction().value as PlayerExchange.NpcRessurectPets)).setKamas(false, (numb).toLong())
                        } catch (e: NumberFormatException) {
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                }
            }
            ExchangeAction.AUCTION_HOUSE_SELLING -> {
                when (packet[3]) {
                    '-' -> {
                        var count = 0
                        var cheapestID = 0
                        try {
                            cheapestID = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0].toInt()
                            count = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1].toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio HDV '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                        if (count <= 0)
                            return
                        val recover = player.getAccount().recoverItem(cheapestID) //Quita el objeto de la lista de venta del cuenta
                        if(recover) {
                            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(client, '-', "",(cheapestID).toString()+ "")
                            // DEMONIS_HDV_RELIST_REFRESH_1541
                            // El retirada de una ofrece debe reconstruire immediatement la lista vendeur.
                            // Sin este rafraichissement, el cliente conserva un estado local obsoleto que
                            // impide de remettre el mismo objeto en venta hasta el próximo EL completo.
                            val currentHdv = (World.world.getHdv(java.lang.Math.abs((player.getExchangeAction().value as Int))))
                            if (currentHdv != null) {
                                SocketManager.GAME_SEND_HDVITEM_SELLING(player, currentHdv)
                            }

                        }
                        else{
                            player.sendMessage("Se ha detectado un error durante el proceso, informa del problema en la sección 'Soporte'|'Bug' de Discord ")
                        }
                    }
                    '+' -> {
                        if ((java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1]).toInt() > 127) {
                            SocketManager.GAME_SEND_MESSAGE(player, "Has alcanzado el límite máximo del número de objetos.")
                            return
                        }

                        var itmID = 0L
                         var price = 0
                        var amount = 0
                        try {
                            itmID = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0].toLong()
                            amount = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1].toByte().toInt()
                            price = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[2].toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio HDV '" + packet + "' => " + e.message)
                            // Arrive quand price n'est pas dans le pacquet. C'est que le joueur ne veut pas mettre dans un hdv, mais dans autre chose ... Un paquet qui est MO+itmID || qt?
                            // Peeut-?tre apr?sa voir utilis!!? le concasseur ...
                            log.error("Error en movementItemOrKamas", e)
                            SocketManager.GAME_SEND_MESSAGE(player, "Se ha producido un error al poner en venta tu objeto. Por favor reconéctate para corregir el error. Personaje " + client.getPlayer().getName() + " y paquete " + packet + ".")
                            return
                        }

                        if (amount <= 0 || price <= 0)
                            return
                        if (java.util.regex.Pattern.compile("\\|").split(packet.substring(1))[2] == "0" || java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[2] == "0" || java.util.regex.Pattern.compile("\\|").split(packet.substring(3))[2] == "0")
                            return

                        val curHdv = World.world.getHdv(java.lang.Math.abs((player.getExchangeAction().value as Int))) ?: return
                        curHdv.hdvId
                        val taxe = ((price).toInt() * (curHdv.taxe / 100))
                        if (taxe < 0)
                            return

                        if (!player.hasItemGuid(itmID))//V?rifie si le this.playernnage a bien l'item sp?cifi? et l'argent pour payer la taxe
                            return
                        if (player.getAccount().countHdvEntries(curHdv.hdvId) >= curHdv.maxAccountItem) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "058")
                            return
                        }
                        if (player.getKamas() < taxe) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "176")
                            return
                        }

                        var obj = World.world.getGameObject(itmID) //R?cup?re el objeto
                        if (obj!!.isAttach()) return
                        player.addKamas((taxe * -1).toLong()) //Retire le importe de la taxe au this.playernnage
                        SocketManager.GAME_SEND_STATS_PACKET(player) //Pone a día los kamas del cliente

                        val qua = if (amount == 1) 1 else if (amount == 2) 10 else 100
                        if (qua > obj.getQuantity())//Si quiere poner más de esta objeto en venta que este que él poss?de
                            return
                        val rAmount = (java.lang.Math.pow(10.0, amount.toDouble()) / 10).toInt()
                        val newQua = (obj.getQuantity() - rAmount)
                        if (newQua <= 0)//Si es varios objetos juntos quita solo la quantit? de posta en venta
                        {
                            player.removeItem(itmID) //Enl?ve l'item de l'inventaire du this.playernnage
                            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, itmID) //Envía un paquete al cliente para quitar el objeto de su inventario
                        } else {
                            obj.setQuantity(obj.getQuantity() - rAmount)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, obj)
                            val newObj = GameObject.getCloneObjet(obj, rAmount)
                            World.world.addGameObject(newObj, true)
                            obj = newObj
                        }
                        val toAdd = HdvEntry(World.world.getNextObjectHdvId(), price, amount.toByte(), player.getAccount().id, obj)
                        toAdd.sellerPlayer = player.getId()
                        curHdv.addEntry(toAdd, false) // Añade el ofrece en el HDV réellement abierto por el jugador.
                        SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(client, '+', "", toAdd.parseToEmK())
                        // En HDV global, le rafraîchissement doit!! réutiliser l'instance courante.
                        // Una instancia resuelta desde la mapa viderait artificiellement la lista vendeur.
                        SocketManager.GAME_SEND_HDVITEM_SELLING(player, curHdv)
                        Database.getStatics().playerData.update(player)
                        }
                }
            }
            ExchangeAction.CRAFTING -> {
                //Si no acción de crafteo, se se para la
                if (!((player.getExchangeAction().value as JobAction)).isCraft())
                    return
                if (packet[2] == 'O') //((this.player.getExchangeAction()!!.value as JobAction)).getJobCraft() == null
                {
                    packet = packet.replace("-", ";-").replace("+", ";+").substring(4)
                    for (part in java.util.regex.Pattern.compile(";").split(packet)) {
                        try {
                            val c = part[0]
                            val infos = java.util.regex.Pattern.compile("\\|").split(part.substring(1))
                            val id = (infos[0]).toLong()
                            var quantity = (infos[1]).toInt()
                            if (quantity <= 0) return
                            if (c == '+') {
                                if (!player.hasItemGuid(id))
                                    return

                                val obj = player.getItems().get(id)
                                if (obj == null || obj.isAttach())
                                    return
                                if (obj.getQuantity() < quantity)
                                    quantity = obj.getQuantity()
                                if(obj.getObvijevanId() != 0){
                                    player.sendMessage("No es posible fabricar/FM un item Obvijevant, empieza por disociar tu item de su Obvejivant")
                                    return
                                }

                                if(obj.getMimibiote() != -1){
                                    player.sendMessage("No es posible fabricar/FM un item Mimibiote, empieza por disociar tu item de su mimibiote")
                                    return
                                }


                                ((player.getExchangeAction().value as JobAction)).addIngredient(player, id, quantity)
                            } else if (c == '-') {
                                ((player.getExchangeAction().value as JobAction)).addIngredient(player, id, -quantity)
                            }
                        } catch (e: Exception) {
                            log.error("Error en movementItemOrKamas", e)
                        }
                    }
                } else if (packet[2] == 'R') {
                    if (((player.getExchangeAction().value as JobAction)).getJobCraft() == null) {
                        val job = ((player.getExchangeAction().value as JobAction))
                        ((player.getExchangeAction().value as JobAction)).setJobCraft(((player.getExchangeAction().value as JobAction)).oldJobCraft)
                        ready()
                    }
                    ((player.getExchangeAction().value as JobAction)).getJobCraft().setAction((packet.substring(3)).toInt())
                } else if (packet[2] == 'r') {
                    if (player.getExchangeAction().value != null) {
                        if (((player.getExchangeAction().value as JobAction)).getJobCraft() != null) {
                            ((player.getExchangeAction().value as JobAction)).broken = true
                        }
                    }
                }
            }
            ExchangeAction.IN_BANK -> {
                when (packet[2]) {
                    'G' -> {
                        if (Main.INSTANCE.tradeAsBlocked)
                            return
                        var kamas = 0L
                        try {
                            kamas = (packet.substring(3)).toLong()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Banco '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                        if (kamas == 0L)
                            return

                        synchronized(player) { synchronized(player.getAccount()) {
                        if (kamas > 0)//Si Se añade de kamas a la banco
                        {
                            val player = this.player!!
                            if (player.getKamas() < kamas)
                                kamas = player.getKamas()
                            // TODO : La gestión de négatif
                            if(Formulas.willLongAdditionOverflow(player.getBankKamas(),kamas)){
                                player.setBankKamas(player.getBankKamas() + kamas) //Se ajthise los kamas a la banco
                                player.setKamas(player.getKamas() - kamas) //On retire les kamas du this.playernnage
                            }
                            else{
                                player.setBankKamas(player.getBankKamas() + kamas) //Se ajthise los kamas a la banco
                                player.setKamas(player.getKamas() - kamas) //On retire les kamas du this.playernnage
                            }

                            //(this.player.setBankKamas(this.player.getBankKamas())!! + kamas) //On ajthise les kamas a la banque
                            //(this.player.setKamas(this.player!!.getKamas())!! - kamas) //On retire les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(player)
                            SocketManager.GAME_SEND_EsK_PACKET(player, "G" + player.getBankKamas())
                        } else {
                            kamas = -kamas //Se repasse en positif
                            val player = this.player!!
                            if (player.getBankKamas() < kamas)
                                kamas = player.getBankKamas()
                            player.setBankKamas(player.getBankKamas() - kamas) //Se quita los kamas de la banco
                            player.setKamas(player.getKamas() + kamas) //On ajthise les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(player)
                            SocketManager.GAME_SEND_EsK_PACKET(player, "G" + player.getBankKamas())
                        }
                        }}

                    }
                    'O' -> {
                        if (Main.INSTANCE.tradeAsBlocked)
                            return
                        var guid = 0L
                        var qua = 0
                        try {
                            guid = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0]).toLong()
                            qua = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1]).toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Banco '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }

                        if (guid == 0.toLong() || qua <= 0)
                            return

                        when (packet[3]) {
                            '+' -> player.addInBank(guid, qua)
                            '-' -> {
                                val `object` = World.world.getGameObject(guid)
                                if(`object` != null) {
                                    if (`object`.getTxtStat().containsKey(Constant.STATS_OWNER_1)) {
                                        val player = World.world.getPlayerByName((`object`.getTxtStat().get(Constant.STATS_OWNER_1))!!)
                                        if (player != null) {
                                            if (!player.getName().equals(this.player!!.getName()))
                                                return
                                        }
                                    }
                                    player.removeFromBank(guid, qua)
                                }
                            }
                        }
                    }
                }
            }
            ExchangeAction.IN_TRUNK -> {
                if (Main.INSTANCE.tradeAsBlocked)
                    return
                val t = (player.getExchangeAction().value as Trunk)
                when (packet[2]) {
                    'G' -> {
                        var kamas = 0L
                        try {
                            kamas = (packet.substring(3)).toInt().toLong()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Cofre '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }

                        if (kamas == 0L)
                            return

                        if (kamas > 0)//Si Se ajthise de kamas al cofre
                        {
                            if (player.getKamas() < kamas)
                                kamas = player.getKamas()
                            t.kamas = t.kamas + kamas //On!! ajthise les kamas au coffre
                            player.setKamas(player.getKamas() - kamas) //On retire les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(player)
                        } else {
                            kamas = -kamas //Se repasse en positif
                            if (t.kamas < kamas)
                                kamas = t.kamas
                            t.kamas = t.kamas - kamas //On!! retire les kamas de la banque
                            player.setKamas(player.getKamas() + kamas) //On ajthise les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(player)
                        }
                        World.world.getOnlinePlayers().stream().filter { player -> player!!.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.IN_TRUNK && ((this.player!!.getExchangeAction().value as Trunk)).id == ((player.getExchangeAction().value as Trunk)).id }
                                .forEach { P -> SocketManager.GAME_SEND_EsK_PACKET(P, "G" + t.kamas) }
                        Database.getDynamics().trunkData.update(t)
                    }
                    'O' -> {
                        var guid = 0L
                        var qua = 0
                        try {
                            guid = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0]).toLong()
                            qua = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1]).toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Cofre '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }

                        if (guid == 0.toLong() || qua <= 0)
                            return

                        when (packet[3]) {
                            '+' -> t.addInTrunk(guid, qua, player)
                            '-' -> {
                                t.removeFromTrunk(guid, qua, player)
                            }
                        }
                    }
                }
            }
            ExchangeAction.CRAFTING_SECURE_WITH, ExchangeAction.TRADING_WITH_PLAYER -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            for (arg in java.util.regex.Pattern.compile("\\+").split(packet.substring(4))) {
                                val infos = java.util.regex.Pattern.compile("\\|").split(arg)
                                try {
                                    val guid = (infos[0])!!.toLong()
                                    var qua = (infos[1]).toInt()
                                    val quaInExch = ((player.getExchangeAction().value as PlayerExchange)).getQuaItem(guid, player.getId())
                                    if (!player.hasItemGuid(guid)) {
                                        return
                                    }
                                    val obj = player.getItems()[guid]
                                    if (obj == null){
                                        return
                                    }
                                    if (qua > obj.getQuantity() - quaInExch)
                                        qua = obj.getQuantity() - quaInExch
                                    if (qua <= 0 || obj.isAttach()) {
                                        //this.player.sendMessage("Tu ne peux" + e.getMessage())
                                        return
                                    }
                                    ((player.getExchangeAction().value as PlayerExchange)).addItem(guid, qua, player.getId())
                                } catch (e: NumberFormatException) {
                                    player.sendMessage("Error : PlayerExchange : " + packet + "\n" + e.message)
                                    log.error("Error en movementItemOrKamas", e)
                                    return
                                }
                            }
                        } else {
                            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                val guid = (infos[0]).toLong()
                                val qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!player.hasItemGuid(guid))
                                    return

                                val obj = player.getItems()[guid]
                                if (obj == null)
                                    return
                                if (qua > ((player.getExchangeAction().value as PlayerExchange)).getQuaItem(guid, player.getId()))
                                    return

                                ((player.getExchangeAction().value as PlayerExchange)).removeItem(guid, qua, player.getId())
                            } catch (e: NumberFormatException) {
                                player.sendMessage("Error : PlayerExchange : " + packet + "\n" + e.message)
                                log.error("Error en movementItemOrKamas", e)
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            if(packet.substring(3).contains("NaN")) return
                            var numb = (packet.substring(3)).toLong()
                            if (player.getKamas() < numb)
                                numb = player.getKamas()
                            if (numb < 0)
                                return
                            ((player.getExchangeAction().value as PlayerExchange)).setKamas(player.getId(), numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio PvP '" + packet + "' => " + e.message)
                            log.error("Error en movementItemOrKamas", e)
                            return
                        }
                    }
                }
            }
        }
    
    }

    /* private void recursiveBreakingObject(BreakingObject breakingObject, final int i, int count) {
        if (breakingObject.isStop() || !(i < count)) {
            if (breakingObject.isStop()) this.player.send("Ea2");
            else this.player.send("Ea1");
            breakingObject.isStop = false;
            return;
        }

        TimerWaiter.addNext(() -> {
            this.player.send("EA" + (breakingObject.getCount() - i));
            ArrayList<Couple<Long, Integer>> objects = new ArrayList<>(breakingObject.getObjects());
            this.ready();
            breakingObject.setObjects(objects);
            this.recursiveBreakingObject(breakingObject, i + 1, count);
        }, 1000, TimeUnit.MILLISECONDS);
    }*/
    @Synchronized
        private fun movementItemOrKamasDons(packet: String) {
        if (feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player, packet)) { this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila."); return; }

        val player = this.player!!
        if (player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.CRAFTING_SECURE_WITH) {
            if (((player.getExchangeAction().value as CraftSecure)).getNeeder() == this.player) {
                val type = (java.lang.String.valueOf(packet[0])).toByte()
                when (packet[1]) {
                    'O' -> {
                        val split = java.util.regex.Pattern.compile("\\|").split(packet.substring(3))
                        val adding = packet[2] == '+'
                        val guid = (split[0]).toLong()
                        val quantity = (split[1]).toInt()
                        ((player.getExchangeAction().value as CraftSecure)).setPayItems(type, adding, guid, quantity)
                    }
                    'G' -> {
                        ((player.getExchangeAction().value as CraftSecure)).setPayKamas(type, ((packet.substring(2)).toInt()).toLong())
                    }
                }
            }
        }
    
    }

    private fun askOfflineExchange() {
        val player = this.player ?: return
        if (player.getExchangeAction() != null || player.getFight() != null || player.isAway())
            return
        if (player.parseStoreItemsList().isEmpty()) {
            SocketManager.GAME_SEND_Im_PACKET(player, "123")
            return
        }
        if (SoulStone.isInArenaMap((player.getCurMap().getId()).toInt()) || player.getCurMap().mapNoMerchant()) {
            SocketManager.GAME_SEND_Im_PACKET(player, "113")
            return
        }
        if (player.getCurMap().getId().toInt() == 33 || player.getCurMap().getId().toInt() == 38 || player.getCurMap().getId().toInt() == 4601 || player.getCurMap().getId().toInt() == 4259 || player.getCurMap().getId().toInt() == 8036 || player.getCurMap().getId().toInt() == 10301) {
            if (this.player!!.getCurMap().getStoreCount() >= 25) {
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "125;25")
                return
            }
        } else if (player.getCurMap().getStoreCount() >= 6) {
            SocketManager.GAME_SEND_Im_PACKET(player, "125;6")
            return
        }
        for (entry in player.getStoreItems().entries) {
            if (entry.value <= 0) {
                client.kick()
                return
            }
        }


        val taxe = player.storeAllBuy() / 1000
        if (taxe < 0) {
            client.kick()
            return
        }

        SocketManager.GAME_SEND_Eq_PACKET(player, (taxe).toLong())
    }

    private fun offlineExchange() {
        if (SoulStone.isInArenaMap((this.player!!.getCurMap().getId()).toInt()) || this.player!!.getCurMap().mapNoMerchant()) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "113")
            return
        }
        val player = this.player!!
        if (player.getCurMap().getId().toInt() == 33 || player.getCurMap().getId().toInt() == 38 || player.getCurMap().getId().toInt() == 4601 || player.getCurMap().getId().toInt() == 4259 || player.getCurMap().getId().toInt() == 8036 || player.getCurMap().getId().toInt() == 10301) {
            val player = this.player!!
            if (player.getCurMap().getStoreCount() >= 25) {
                SocketManager.GAME_SEND_Im_PACKET(player, "125;25")
                return
            }
        } else if (player.getCurMap().getStoreCount() >= 6) {
            SocketManager.GAME_SEND_Im_PACKET(player, "125;6")
            return
        }
        val taxe = player.storeAllBuy() / 1000
        if (player.getKamas() < taxe) {
            SocketManager.GAME_SEND_Im_PACKET(player, "176")
            return
        }
        if (taxe < 0) {
            SocketManager.GAME_SEND_MESSAGE(player, "Error de modo mercader, la suma es negativa.")
            return
        }
        val orientation = Formulas.getRandomValue(1, 3)
        player.setKamas(player.getKamas() - taxe)
        player.set_orientation(orientation)
        val map = (player.getCurMap())
        player.setShowSeller(true)
        World.world.addSeller(player)
        client.kick()
        map.getPlayers().stream().filter { player -> player != null && player.isOnline() }.forEach { player -> SocketManager.GAME_SEND_MERCHANT_LIST(player, player!!.getCurMap().getId()) }
    }

    @Synchronized
        private fun putInInventory(packet: String) { // TODO : gestionado que los caso de echange interno sin cambiar aquella con de objetos
        val player = this.player ?: return
        if(player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.IN_MOUNTPARK) {
            var id = -1L
            val park = player.getCurMap().getMountPark()
            var mount: Mount? = null
            try { id = (packet.substring(3)).toLong(); } catch (ignored: Exception) {}

            when (packet[2]) {
                'C' -> {
                    if(id == -1L || !player.hasItemGuid((id).toLong()))
                        return
                    if(park!!.hasEtableFull(player.getId())) {
                        player.send("Im1105")
                        return
                    }

                    val `object` = World.world.getGameObject((id).toLong())
                    if(`object` == null || `object`.getTemplate() == null || `object`.getTemplate().getType() != Constant.ITEM_TYPE_CERTIF_MONTURE || `object`.getQuantity() != 1) {
                        this.player!!.send("Im1104")
                        return
                    }

                    val mountReference = `object`.getStats().getEffect(Constant.STATS_DD_ID)
                    val mountId = if (mountReference > 0) -mountReference else mountReference
                    if(mountId >= 0) {
                        player.send("Im1104")
                        return
                    }
                    mount = World.world.getMountById(mountId)
                    if(mount == null || World.world.checkIfDDAlreadySomeWhereElse(mountId)) {
                        player.send("Im1104")
                        return
                    }

                    val previousOwner = mount.getOwner()
                    mount.setOwner(player.getId())
                    park.etable.add(mount)
                    // El étable es persistée antes de la consommation del certificado : un crash intermédiaire privilégie un duplicado détectable más aunque una pérdida de montura.
                    if(!Database.getDynamics().mountParkData.updateSafe(park)) {
                        park.etable.remove(mount)
                        mount.setOwner(previousOwner)
                        SocketManager.GAME_SEND_MESSAGE(player,"La transferencia de la montura ha fallado. El certificado ha sido conservado.")
                        return
                    }

                    // El inventario, el propietario de la Mount y la eliminación del certificado su validés en una transacción de la base estático.
                    player.removeItem((id).toLong())
                    if(!Database.getStatics().mountData.transferCertificateToStableSafe(mount, this.player, `object`)) {
                        player.getItems().put((id).toLong(), `object`)
                        park.etable.remove(mount)
                        mount.setOwner(previousOwner)
                        if(!Database.getDynamics().mountParkData.updateSafe(park)) {
                            log.error("[v1.5.4] Fallo crítico del rollback de establo para la montura " + mountId + ". El certificado se ha conservado.")
                        }
                        SocketManager.GAME_SEND_MESSAGE(player,"La transferencia de la montura ha fallado. El certificado ha sido conservado.")
                        return
                    }

                    World.world.removeGameObject((id).toLong())
                    `object`.getTxtStat().remove(EffectConstant.EFFECTID_INVALID_MOUNT)
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, `object`.getGuid())
                    SocketManager.GAME_SEND_Ee_PACKET(player,if (mount.getSize() == 50) '~' else '+', mount.parse())
                }
                'c' -> {
                    mount = World.world.getMountById(id.toInt())
                    if(!park!!.etable.contains(mount) || mount == null)
                        return

                    park.etable.remove(mount)
                    mount.setOwner(player.getId())
                    val `object` = Constant.getParchoTemplateByMountColor(mount.getColor())!!.createNewItem(1, false,0)
                    `object`!!.setMountStats(player, mount, false)
                    World.world.addGameObject(`object`, true)
                    player.addObjet(`object`)
                    SocketManager.GAME_SEND_Ee_PACKET(player, '-',(mount.getId()).toString()+ "")
                    Database.getStatics().mountData.update(mount)
                    Database.getStatics().playerData.update(player)
                }
                'g' -> {
                    mount = World.world.getMountById(id.toInt())
                    if(!park!!.etable.contains(mount) || mount == null) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "1104")
                        return
                    }
                    if(player.getMount() != null) {
                        SocketManager.GAME_SEND_BN(client)
                        return
                    }
                    if(mount.getFecundatedDate() != -1.toLong()) {
                        SocketManager.GAME_SEND_BN(client)
                        return
                    }

                    mount.setOwner(player.getId())
                    park.etable.remove(mount)
                    player.setMount(mount)
                    SocketManager.GAME_SEND_Re_PACKET(player, "+", mount)
                    SocketManager.GAME_SEND_Ee_PACKET(player, '-',(mount.getId()).toString()+ "")
                    SocketManager.GAME_SEND_Rx_PACKET(player)
                    Database.getStatics().mountData.update(mount)
                    Database.getStatics().playerData.update(player)
                }
                'p' -> {
                    if(player.getMount() != null && player.getMount()!!.getId().toLong() == id) {
                        if(park!!.hasEtableFull(player.getId())) {
                            player.send("Im1105")
                            return
                        }

                        mount = player.getMount()
                        if(mount!!.objects.size == 0) {
                            if(player.isOnMount())
                                player.toogleOnMount()
                            if(!park.etable.contains(mount))
                                park.etable.add(mount)
                            mount.setOwner(player.getId())
                            player.setMount(null)
                            Database.getStatics().mountData.update(mount)
                            SocketManager.GAME_SEND_Ee_PACKET(player,if (mount.getSize() == 50) '~' else '+', mount.parse())
                            SocketManager.GAME_SEND_Re_PACKET(player, "-", null)
                            SocketManager.GAME_SEND_Rx_PACKET(player)
                        } else {
                            SocketManager.GAME_SEND_Im_PACKET(player, "1106")
                        }
                        Database.getStatics().mountData.update(mount)
                        Database.getStatics().playerData.update(player)
                    }
                }
            }
            Database.getStatics().mountParkData.update(park!!)
        }
    }

    @Synchronized
        private fun putInMountPark(packet: String) {
        val player = this.player ?: return
        if(player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.IN_MOUNTPARK) {
            var id = -1
            val park = player.getCurMap().getMountPark()
            var mount: Mount? = null
            try { id = (packet.substring(3)).toInt();	} catch (ignored: Exception) {}

            when (packet[2]) {
                'g' -> {
                    if(park!!.hasEtableFull(player.getId())) {
                        player.send("Im1105")
                        return
                    }

                    mount = World.world.getMountById(id)
                    if(!park.etable.contains(mount))
                        park.etable.add(mount)
                    park.delRaising(mount.getId())
                    mount.setOwner(player.getId())
                    player.getCurMap().getMountPark()!!.delRaising(id)
                    SocketManager.GAME_SEND_Ef_MOUNT_TO_ETABLE(player, '-',(mount.getId()).toString()+ "")
                    SocketManager.GAME_SEND_Ee_PACKET(player,if (mount.getSize() == 50) '~' else '+', mount.parse())
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), (id).toLong())
                    mount.setMapId((-1).toShort())
                    mount.setCellId(-1)
                    Database.getStatics().mountData.update(mount)
                    Database.getStatics().playerData.update(player)
                }
                'p' -> {
                    if(player.getMount() != null) {
                        if(player.getMount()!!.getObjects().size != 0) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "1106")
                            return
                        }
                    }

                    if(park!!.hasEnclosFull(player.getId())) {
                        player.send("Im1107")
                        return
                    }

                    if(player.getMount() != null && player.getMount()!!.getId() == id) {
                        if (player.isOnMount())
                            player.toogleOnMount()
                        if(player.isOnMount())
                            return
                        player.setMount(null)
                    }

                    mount = World.world.getMountById(id)
                    mount.setOwner(player.getId())
                    mount.setMapId(park.map.id)
                    mount.setCellId(park.placeOfSpawn)
                    park.etable.remove(mount)
                    park.addRaising(id)
                    SocketManager.GAME_SEND_Ef_MOUNT_TO_ETABLE(player, '+', mount.parse())
                    SocketManager.GAME_SEND_Ee_PACKET(player, '-',(mount.getId()).toString()+ "")
                    SocketManager.GAME_SEND_GM_MOUNT_TO_MAP(park.map, mount)
                    Database.getStatics().mountData.update(mount)
                    Database.getStatics().playerData.update(player)
                }
            }
            Database.getStatics().mountParkData.update(park!!)
        }
    }

    private fun request(packet: String) {
        val player = this.player!!
        if (player.getExchangeAction() != null && player.getExchangeAction().type != ExchangeAction.AUCTION_HOUSE_BUYING && player.getExchangeAction().type != ExchangeAction.AUCTION_HOUSE_SELLING) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'O')
            return
        }
        if(player.getFight() != null){
            player.sendMessage("No puedes hacer intercambios durante los combates")
            return
        }

        if (packet.substring(2, 4).equals("13") && player.getExchangeAction() == null) { // Craft s?curis? : celui qui n'a pas le job ( this.player ) souhaite invit? player
            try {
                val split = java.util.regex.Pattern.compile("\\|").split(packet)
                val id = (split[1]).toInt()
                val skill = (split[2]).toInt()
                if( ((163 <= skill && skill <= 169) || (113 <= skill && skill <= 120))  &&  skill != 1 ){
                    this.player!!.sendMessage("La forjamagia múltiple no es operativa")
                    return
                }

                val player = World.world.getPlayer(id)
                if (player == null) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'E')
                    return
                }
                if (player.getCurMap() != this.player!!.getCurMap() || !player.isOnline()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'E')
                    return
                }
                if (player.isAway() || this.player!!.isAway()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'O')
                    return
                }

                val jobs = player.getJobs()
                if (jobs == null)
                    return

                val `object` = player.getObjetByPos(Constant.ITEM_POS_ARME)
                if (!DemonisJobs.TOOLLESS && `object` == null) {
                    this.player!!.send("BN")
                    return
                }
                var ok = false
                for (job in jobs) {
                    if (job.skills.isEmpty())
                        continue
                    if (!DemonisJobs.TOOLLESS && !job.isValidTool(`object`!!.getTemplate().getId()))
                        continue
                    for (cell in this.player!!.getCurMap().getCases()) {
                        if (cell.getObject() != null) {
                            if (cell.getObject()!!.template != null) {
                                val io = cell.getObject()!!.template!!.id
                                val skills = job.skills.get(io)
                                if (skills != null) {
                                    for (arg in skills) {
                                        if (arg == skill && player.getMetierBySkill(skill) != null && PathFinding.getDistanceBetween(player.getCurMap(), player.getCurCell()!!.getId(), cell.getId()) < 4) {
                                            ok = true
                                            break
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if (ok)
                        break
                }

                if (!ok) {
                    this.player!!.send("ERET")
                    return
                }

                val exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, id)
                this.player!!.setExchangeAction(exchangeAction)
                val exchangeAction1: ExchangeAction<Int> = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, this.player!!.getId())
                player.setExchangeAction(exchangeAction1)
                this.player!!.getIsCraftingType().add(13)
                player.getIsCraftingType().add(12)
                this.player!!.getIsCraftingType().add(skill)
                player.getIsCraftingType().add(skill)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(client, this.player!!.getId(), id, 12)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(player.getGameClient(), this.player!!.getId(), id, 12)
            } catch (e: NumberFormatException) {
                log.error("Error en request", e)
            }
            return
        }
        else if (packet.substring(2, 4).equals("12") && player.getExchangeAction() == null) { // Craft s?curis? : celui qui ? le job ( this.player ) souhaite invit? player

            try {
                val split = java.util.regex.Pattern.compile("\\|").split(packet)
                val id = (split[1]).toInt()
                val skill = (split[2]).toInt()
                if( ((163 <= skill && skill <= 169) || (113 <= skill && skill <= 120))  &&  skill != 1 ){
                    this.player!!.sendMessage("La forjamagia múltiple no es operativa")
                    return
                }

                val player = World.world.getPlayer(id)
                if (player == null) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'E')
                    return
                }
                if (player.getCurMap() != this.player!!.getCurMap() || !player.isOnline()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'E')
                    return
                }
                if (player.isAway() || this.player!!.isAway()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'O')
                    return
                }

                val jobs = this.player!!.getJobs()
                if (jobs == null) return
                val `object` = this.player!!.getObjetByPos(Constant.ITEM_POS_ARME)
                if (!DemonisJobs.TOOLLESS && `object` == null) return
                var ok = false
                for (job in jobs) {
                    if (job.skills.isEmpty() || (!DemonisJobs.TOOLLESS && !job.isValidTool(`object`!!.getTemplate().getId()))) continue
                    for (cell in this.player!!.getCurMap().getCases()) {
                        if (cell.getObject() != null) {
                            if (cell.getObject()!!.template != null) {
                                val io = cell.getObject()!!.template!!.id
                                val skills = job.skills.get(io)
                                if (skills != null) {
                                    for (arg in skills) {
                                        if (arg == skill && this.player!!.getMetierBySkill(skill) != null && PathFinding.getDistanceBetween(this.player!!.getCurMap(), this.player!!.getCurCell()!!.getId(), cell.getId()) < 4) {
                                            ok = true
                                            break
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (ok) break
                }

                if (!ok) {
                    this.player!!.sendMessage("Estás demasiado lejos del taller.")
                    return
                }

                var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, id)
                this.player!!.setExchangeAction(exchangeAction)
                exchangeAction = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, this.player!!.getId())
                player.setExchangeAction(exchangeAction)
                this.player!!.getIsCraftingType().add(12)
                player.getIsCraftingType().add(13)
                this.player!!.getIsCraftingType().add(skill)
                player.getIsCraftingType().add(skill)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(client, this.player!!.getId(), id, 12)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(player.getGameClient(), this.player!!.getId(), id, 13)
            } catch (e: NumberFormatException) {
                log.error("Error en request", e)
            }
            return
        }
        else if (packet.substring(2, 4).equals("11") && (player.getExchangeAction() == null || player.getExchangeAction().type == ExchangeAction.AUCTION_HOUSE_SELLING)) {//Ouverture HDV compra
            if(player.getExchangeAction() != null) leaveExchange(player)
            if (player.getDeshonor() >= 5) {
                SocketManager.GAME_SEND_Im_PACKET(player, "183")
                return
            }

            var hdv: Hdv? = null
            // Si se a el servidor en HDV Global
            if(Config.INSTANCE.HDV_GLOBAL) {
                hdv = World.world.getHdv(-1)
            }
            else{
                hdv = World.world.getHdv((player.getCurMap().getId()).toInt())
            }

            if (hdv != null) {
                val info = "1,10,100;" + hdv.getStrCategory() + ";" + hdv.parseTaxe() + ";" + hdv.lvlMax + ";" + hdv.maxAccountItem + ";-1;" + hdv.getSellTime()
                SocketManager.GAME_SEND_ECK_PACKET(player, 11, info)
                val exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.AUCTION_HOUSE_BUYING, -player.getCurMap().getId()) //R?cup?re el ID del mapa y rend esta valor n?gative
                player.setExchangeAction(exchangeAction)
            }
            return
        }
        else if (packet.substring(2, 4).equals("15") && player.getExchangeAction() == null) {
            val mount = player.getMount()
            if(mount != null) {
                val exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.IN_MOUNT, mount.getId())
                player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(client, 15, java.lang.String.valueOf(mount.getId()))
                SocketManager.GAME_SEND_EL_MOUNT_PACKET(player, mount)
                SocketManager.GAME_SEND_Ew_PACKET(player, mount.getActualPods(), mount.getMaxPods())
            }
            return
        }
        else if (packet.substring(2, 4).equals("17") && player.getExchangeAction() == null) {//Ressurection famillier
            val id = ((packet.substring(5)).toInt())
            if (player.getCurMap().getNpc(id) != null) {
                val ech = PlayerExchange.NpcRessurectPets(player, player.getCurMap().getNpc(id).template)
                val exchangeAction: ExchangeAction<PlayerExchange.NpcRessurectPets> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_PETS_RESURRECTION, ech)
                player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(player, 9, java.lang.String.valueOf(id))
            }
        }
        else if (packet.substring(2, 4).equals("19") && player.getExchangeAction() == null) {// To Selling stuff
            val id = ((packet.substring(5)).toInt())
            if (player.getCurMap().getNpc(id) != null) {
                val ech = PlayerExchange.NpcExchangeSellItem(player, player.getCurMap().getNpc(id).template)
                val exchangeAction: ExchangeAction<PlayerExchange.NpcExchangeSellItem> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_SELL_STUFF, ech)
                player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(player, 2, java.lang.String.valueOf(id))
            }
        }
        else if (packet.substring(2, 4).equals("20") && player.getExchangeAction() == null) { // To break `objeto`
            val id = ((packet.substring(5)).toInt())
            if (player.getCurMap().getNpc(id) != null) {
                val ech = PlayerExchange.NpcBreakItem(player, player.getCurMap().getNpc(id).template)
                val exchangeAction: ExchangeAction<PlayerExchange.NpcBreakItem> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_BREAK, ech)
                player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(player, 2, java.lang.String.valueOf(id))
            }
        }
        else if (packet.substring(2, 4).equals("10") && (player.getExchangeAction() == null || player.getExchangeAction().type == ExchangeAction.AUCTION_HOUSE_BUYING) ) {//Ouverture HDV venta
            if(player.getFight() != null){
                SocketManager.GAME_SEND_Im_PACKET(player, "183")
                return
            }
            if(player.getExchangeAction() != null) leaveExchange(player)
            if (player.getDeshonor() >= 5) {
                SocketManager.GAME_SEND_Im_PACKET(player, "183")
                return
            }

            var hdv: Hdv? = null
            // Si se a el servidor en HDV Global
            if(Config.INSTANCE.HDV_GLOBAL) {
                hdv = World.world.getHdv(-1)
            }
            else{
                hdv = World.world.getHdv((player.getCurMap().getId()).toInt())
            }

            //Hdv hdv = World.world.getHdv(this.player.getCurMap().getId())
            if (hdv != null) {
                val infos = "1,10,100;" + hdv.getStrCategory() + ";" + hdv.parseTaxe() + ";" + hdv.lvlMax + ";" + hdv.maxAccountItem + ";-1;" + hdv.getSellTime()
                SocketManager.GAME_SEND_ECK_PACKET(player, 10, infos)
                var exchangeAction: ExchangeAction<Int>? = null
                if(Config.INSTANCE.HDV_GLOBAL) {
                    exchangeAction = ExchangeAction(ExchangeAction.AUCTION_HOUSE_SELLING, -World.world.changeHdv(-1))
                }
                else{
                    exchangeAction = ExchangeAction(ExchangeAction.AUCTION_HOUSE_SELLING, -World.world.changeHdv((player.getCurMap().getId()).toInt()))
                }

                player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_HDVITEM_SELLING(player, hdv)
            }

            /*else
            {
                var infos = "1,10,100;" + hdv.getStrCategory() + ";" + hdv.parseTaxe() + ";" + hdv.getLvlMax() + ";" + hdv.getMaxAccountItem() + ";-1;" + hdv.getSellTime()
                SocketManager.GAME_SEND_ECK_PACKET(this.player, 10, infos)
                var exchangeAction = ExchangeAction(ExchangeAction.AUCTION_HOUSE_SELLING, - World.world.changeHdv(this.player.getCurMap().getId()))
                this.player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_HDVITEM_SELLING(this.player, hdv)
            }*/
            return
        }
        if (player.getExchangeAction() != null) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'O')
            return
        }
        var id = 0
        when (packet[2]) {
            '0' -> {
                id = (packet.substring(4)).toInt()
                val npc = player.getCurMap().getNpc(id)
                if (npc != null) {
                    if (feature.gladiatrool.GladiaRuntime.openWalletShop(this.player, id)) return
                    val exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC, id)
                    player.setExchangeAction(exchangeAction)
                    SocketManager.GAME_SEND_ECK_PACKET(client, 0, java.lang.String.valueOf(id))
                    val itemIDMoney = npc.template.UsespecificMoney()
                    if(npc.template.UsespecificMoney() != -1){
                        player.sendMessage("Atención, este PNJ compra con "+ World.world.getObjTemplate(itemIDMoney)!!.getName())
                    }
                    SocketManager.GAME_SEND_ITEM_VENDOR_LIST_PACKET(client, npc)
                }
            }
            '1' -> {
                try {
                    id = packet.substring(4).toInt()
                    val target = World.world.getPlayer(id)
                    if (target == null || target.getCurMap() != player.getCurMap() || !target.isOnline() || target.getId() == player.getId()) {
                        SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'E')
                        return
                    }
                    if (target.isAway() || player.isAway() || target.getExchangeAction() != null || player.getExchangeAction() != null) {
                        SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'O')
                        return
                    }
                    if (target.getGroupe() != null && player.getGroupe() == null) {
                        if (target.getGroupe()?.isPlayer() == false) {
                            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'E')
                            return
                        }
                    }
                    var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.TRADING_WITH_PLAYER, id)
                    player.setExchangeAction(exchangeAction)
                    exchangeAction = ExchangeAction(ExchangeAction.TRADING_WITH_PLAYER, player.getId())
                    target.setExchangeAction(exchangeAction)
                    player.getIsCraftingType().add(1)
                    target.getIsCraftingType().add(1)
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(client, player.getId(), id, 1)
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(target.getGameClient(), player.getId(), id, 1)
                } catch (e: NumberFormatException) {
                    log.error("Error en request", e)
                }
            }
            '2' -> {
                id = ((packet.substring(4)).toInt())
                if (player.getCurMap().getNpc(id) != null) {
                    val ech = PlayerExchange.NpcExchange(player, player.getCurMap().getNpc(id).template)
                    val exchangeAction: ExchangeAction<PlayerExchange.NpcExchange> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_EXCHANGE, ech)
                    player.setExchangeAction(exchangeAction)
                    SocketManager.GAME_SEND_ECK_PACKET(player, 2, java.lang.String.valueOf(id))
                }
            }
            '4' -> {
                id = Integer.valueOf(java.util.regex.Pattern.compile("\\|").split(packet)[1])
                val seller = World.world.getPlayer(id)
                if (seller == null || !seller.isShowSeller() || seller.getCurMap() != player.getCurMap()) return
                val exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.TRADING_WITH_OFFLINE_PLAYER, id)
                player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(player, 4, java.lang.String.valueOf(seller.getId()))
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(seller, player)
            }
            '6' -> {
                val exchangeAction = ExchangeAction(ExchangeAction.TRADING_WITH_ME, player.getId())
                player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(player, 6, "")
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(player, player)
            }
            '8' -> {
                val collector = World.world.getCollector((packet.substring(4)).toInt())
                if (collector == null || collector.inFight > 0 || collector.inExchange || collector.guildId != player.getGuild()!!.id || collector.map != player.getCurMap().getId())
                    return
                if (!player.getGuildMember()!!.canDo(Constant.G_COLLPERCO)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "1101")
                    return
                }
                collector.inExchange = true
                val exchangeAction = ExchangeAction(ExchangeAction.TRADING_WITH_COLLECTOR, collector.id)
                player.setExchangeAction(exchangeAction)
                player.DialogTimer()
                SocketManager.GAME_SEND_ECK_PACKET(client, 8, java.lang.String.valueOf(collector.id))
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_PERCEPTEUR(client, collector)
            }
            '9' -> {
                id = ((packet.substring(4)).toInt())
                if (player.getCurMap().getNpc(id) != null) {
                    val ech = PlayerExchange.NpcExchangePets(player, player.getCurMap().getNpc(id).template)
                    player.setExchangeAction(ExchangeAction(ExchangeAction.TRADING_WITH_NPC_PETS, ech))
                    SocketManager.GAME_SEND_ECK_PACKET(player, 9, java.lang.String.valueOf(id))
                }
            }
        }
    }

    private fun sell(packet: String) {
        try {
            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            val id = (infos[0]).toLong()
            val quantity = (infos[1]).toInt()
            val player = this.player!!
            if (!player.hasItemGuid(id)) {
                SocketManager.GAME_SEND_SELL_ERROR_PACKET(client)
                return
            }

            player.sellItem(id, quantity)
        } catch (e: Exception) {
            log.error("Error en sell", e)
            SocketManager.GAME_SEND_SELL_ERROR_PACKET(client)
        }
    }

    private fun bookOfArtisant(packet: String) {
        when (packet[2]) {
            'F' -> {
                val Metier = (packet.substring(3)).toInt()
                var cant = 0
                for (artissant in World.world.getOnlinePlayers()) {
                    if (artissant.getMetiers().isEmpty())
                        continue
                    var send = ""
                    val id = artissant.getId()
                    val name = artissant.getName()
                    val color =(artissant.getColor1()).toString()+ "," + artissant.getColor2() + "," + artissant.getColor3()
                    val accesoire = artissant.getGMStuffString()
                    val sex = ((artissant.getSexe()).toInt()).toInt()
                    val map = artissant.getCurMap().getId()
                    val inJob = if ((map.toInt() == 8731 || map.toInt() == 8732)) 1 else 0
                    val classe = artissant.getClasse()
                    for (SM in artissant.getMetiers().values) {
                        if (SM.template.id != Metier)
                            continue
                        cant++
                        send = "+" + SM.template.id + ";" + id + ";" + name + ";" + SM.get_lvl() + ";" + map + ";" + inJob + ";" + classe + ";" + sex + ";" + color + ";" + accesoire + ";" + SM.getOptBinValue() + "," + SM.slotsPublic
                        SocketManager.SEND_EJ_LIVRE((this.player)!!, send)
                    }
                }
                if (cant == 0)
                    SocketManager.GAME_SEND_MESSAGE((this.player)!!, "En estos momentos no hay ningún artesano disponible del oficio que buscas.")
            }
        }
    }

    private fun setPublicMode(packet: String) {
        when (packet[2]) {
            '+' -> {
                val player = this.player!!
                player.setMetierPublic(true)
                var metier = ""
                var first = false
                for (SM in player.getMetiers().values) {
                    SocketManager.SEND_Ej_LIVRE(player, "+" + SM.template.id)
                    if (first)
                        metier += ";"
                    metier += JobConstant.actionMetier(SM.template.id)
                    first = true
                }
                SocketManager.SEND_EW_METIER_PUBLIC(player, "+")
                SocketManager.SEND_EW_METIER_PUBLIC(player, "+" + player.getId() + "|" + metier)
                }
            '-' -> {
                val player = this.player!!
                player.setMetierPublic(false)
                for (metiers in player.getMetiers().values) {
                    SocketManager.SEND_Ej_LIVRE(player, "-" + metiers.template.id)
                }
                SocketManager.SEND_EW_METIER_PUBLIC(player, "-")
                SocketManager.SEND_EW_METIER_PUBLIC(player, "-" + player.getId())
            }
        }
    }
}
