package kernel;

import client.Player;
import client.other.Stats;
import common.SocketManager;
import game.action.ExchangeAction;
import `object`.ObjectTemplate;

import java.util.ArrayList;

object Boutique {
    @JvmField
    val items: MutableList<ObjectTemplate> = ArrayList()

    private var packet: String? = null

    /**
     * Sprint 42: la tienda de puntos solo vende apariencia (`docs/donaciones.md`). Coiffes, capas y
     * escudos sin efectos de combate, el Mimibiote y la poción de cambio de sexo; el resto de lo que
     * `item_template.boutique` marca (mascotas, Dofus, runas, Ogrines, monturas...) se queda fuera.
     */
    private val COSMETIC_TYPES = setOf(Constant.ITEM_TYPE_COIFFE, Constant.ITEM_TYPE_CAPE, Constant.ITEM_TYPE_BOUCLIER)
    private val COSMETIC_IDS = setOf(4, 10862) // Mimibiote, Potion de changement de sexe
    /** Efectos que no cambian el combate: 983 (0x3d7), fecha hasta la que el objeto no se intercambia. */
    private val HARMLESS_EFFECTS = setOf(983)

    @JvmStatic
    fun isCosmetic(id: Int, type: Int, statsTemplate: String?): Boolean {
        if (id in COSMETIC_IDS) return true
        if (type !in COSMETIC_TYPES) return false
        return statsTemplate.orEmpty().split(',').filter(String::isNotBlank)
            .all { it.substringBefore('#').toIntOrNull(16) in HARMLESS_EFFECTS }
    }

    /** Si la tienda vende esta plantilla (lo comprueba la compra, `ExchangePackets.buy`). */
    @JvmStatic
    fun sells(id: Int): Boolean = items.any { it.id == id && isCosmetic(it.id, it.type, it.strTemplate) }

    /** Con saldo negativo (una devolución) no se compra nada, aunque el precio sea 0. */
    @JvmStatic
    fun canAfford(balance: Int, price: Int): Boolean = balance >= 0 && balance >= price

    @JvmStatic
    fun initPacket() {
        items.removeIf { !isCosmetic(it.id, it.type, it.strTemplate) }
        packet = getObjectList()
    }

    @JvmStatic
    fun open(player: Player) {
        if (player.getExchangeAction() != null) {
            player.sendMessage("No puedes acceder a la tienda, ya estás en un intercambio")
            return
        }
        //player.boutique = true;
        player.setExchangeAction(ExchangeAction(ExchangeAction.TRADING_WITH_BOUTIQUE, 0))
        SocketManager.send(player, "ECK20|1")
        SocketManager.send(player, "EY$packet")
        feature.donations.Donations.sendBalance(player)
    }

    private fun getObjectList(): String {
        val items = StringBuilder()
        for (obj in Boutique.items) {
            //Stats stats = obj.generateNewStatsFromTemplate(obj.getStrTemplate(), true,3);
            val stats: Stats
            if (obj.id == 9624) {
                stats = Stats()
            } else {
                stats = obj.generateNewStatsFromTemplate(obj.strTemplate, true, 3)
            }
            items.append(obj.id).append(";").append(stats.parseToItemSetStats()).append(";").append(obj.points).append("|")
        }
        return items.toString()
    }
}
