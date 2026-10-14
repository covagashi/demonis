package feature.frigost.quests

import client.Player
import `object`.GameObject
import `object`.ObjectAction
import game.world.World

/** Whitelisted misión travel recompensas through the native one-use poción ruta. */
object QuestTravels {
    @JvmStatic
    fun use(player: Player?, item: GameObject?, target: Player?, quantity: Int): Boolean {
        if (item == null || QuestTravelTemplates.map(item.getTemplate().getId()) == 0) return false
        if (player == null) return true
        synchronized(player) {
            QuestPersistenceFence.nativeWrite().use {
                val id = item.getTemplate().getId()
                val map = QuestTravelTemplates.map(id)
                val cell = QuestTravelTemplates.cell(id)
                if (quantity != 1 || target != null && target !== player || player.getFight() != null || player.isAway() || player.getCurMap() == null || player.cantTP() || !player.isOnline() || player.getGameClient() == null || player.getDoAction()
                    || item.getQuantity() < 1 || item.getPosition() != -1 || player.getItems().get(item.getGuid()) !== item || World.world.getGameObject(item.getGuid()) !== item || !QuestPersistenceFence.objectAllowed(item.getGuid(), item)
                    || !QuestTravelTemplates.allowed(id, player.getCurMap().getId().toInt())) return true
                val destination = World.world.getMap(map.toShort())
                if (destination == null || destination.getCase(cell) == null || !destination.getCase(cell)!!.isWalkable(true)) return true
                ObjectAction("0", "$map,$cell", "").apply(player, null, item.getGuid(), -1, 1)
            }
        }
        return true
    }
}
