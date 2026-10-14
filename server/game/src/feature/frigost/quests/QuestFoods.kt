package feature.frigost.quests

import client.Player
import `object`.GameObject
import `object`.ObjectAction

/** Only newly mapped foods; preserves native healing, quantity and consumption. */
object QuestFoods {
    @JvmStatic
    fun use(player: Player?, item: GameObject?, target: Player?, cell: Int, quantity: Int): Boolean {
        if (item == null || !QuestFoodTemplates.healing(item.getTemplate().getId())) return false
        if (player == null || player.getFight() != null || player.isAway() || (target != null && target !== player)
            || quantity < 1 || item.getQuantity() < quantity || player.getItems().get(item.getGuid()) !== item) return true
        QuestPersistenceFence.nativeWrite().use {
            if (!QuestPersistenceFence.objectAllowed(item.getGuid(), item)) return true
            val actions = QuestFoodTemplates.actions(item.getTemplate().getId())
            if (actions == "110,139" && player.getCurPdv() == player.getMaxPdv() && player.getEnergy() == 10000) return true
            ObjectAction("3", actions, "").apply(player, null, item.getGuid(), cell, quantity)
        }
        return true
    }
}
