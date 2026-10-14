package feature.frigost.quests

import java.util.*
import client.Player
import `object`.GameObject
import feature.frigost.quests.QuestTransactionStore.*

/** Equip a misión follower in the same transacción como its payment and recompensa.
 * The ordinary planner remains backpack-only; never overwrite another follower. */
object QuestFollowers {
    @JvmStatic
    fun equipRewards(inventory: List<Item>, changes: List<ItemChange>) {
        var occupied = inventory.stream().anyMatch { i -> i.position == 24 || QuestFollowerTemplates.gfx(i.template) > 0 }
        for (change in changes) {
            if (change.after == null || QuestFollowerTemplates.gfx(change.after!!.template) == 0) continue
            if (occupied || change.before != null || change.after!!.quantity != 1 || change.after!!.position != -1)
                throw IllegalStateException("Termina la escolta de tu seguidor actual antes de esta adopción. Ningún objeto entregado.")
            change.after!!.position = 24
            occupied = true
        }
    }

    @JvmStatic
    fun owned(player: Player, template: Int): Long {
        var count = 0L
        for (item in player.getItems().values) if (item.getTemplate().getId() == template) count = Math.addExact(count, item.getQuantity().toLong())
        return count
    }

    @JvmStatic
    fun blocksMovement(player: Player?, packet: String?): Boolean {
        if (player == null || packet == null || !packet.startsWith("OM")) return false
        try {
            val item = player.getItems().get(java.lang.Long.parseLong(packet.substring(2).javaSplit("|")[0]))
            return item != null && QuestFollowerTemplates.gfx(item.getTemplate().getId()) > 0
        } catch (malformed: NumberFormatException) {
            return false
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

