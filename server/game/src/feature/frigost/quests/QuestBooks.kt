package feature.frigost.quests

import client.Player
import `object`.GameObject

/** Native documents: reading never consumes; only mapped quest reads advance. */
object QuestBooks {
    @JvmStatic
    fun use(player: Player?, `object`: GameObject?, target: Player?): Boolean {
        if (`object` == null) return false
        val document = QuestBookTemplates.document(`object`.getTemplate().getId()) ?: return false
        if (player == null || player.getFight() != null || player.isAway() || target != null && target !== player
            || `object`.getQuantity() < 1 || player.getItems().get(`object`.getGuid()) !== `object`) return true
        player.send("dCK" + document)
        FrigostQuestRuntime.readBook(player, `object`)
        return true
    }
}
