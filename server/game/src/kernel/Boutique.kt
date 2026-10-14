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

    @JvmStatic
    fun initPacket() {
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
