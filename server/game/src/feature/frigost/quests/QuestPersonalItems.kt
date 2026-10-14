package feature.frigost.quests

import client.Player
import `object`.GameObject

/** Server-side restricciones for mapped personal objetos only. Misión payments use
 * the transactional planner, not a transferable objeto or a cliente-only filter. */
object QuestPersonalItems {
    @JvmStatic
    fun personal(item: GameObject?): Boolean {
        return item != null && item.getTemplate() != null && QuestPersonalTemplates.contains(item.getTemplate().getId())
    }

    @JvmStatic
    fun blockedPacket(player: Player?, packet: String?): Boolean {
        if (player == null || packet == null) return false
        var items: String? = null
        if (packet.startsWith("EMO+") || packet.startsWith("EMO-")) items = packet.substring(4)
        else if (packet.startsWith("Od") || packet.startsWith("OD")) items = packet.substring(2)
        if (items == null) return false
        for (entry in items.javaSplit("+"))
            try {
                if (personal(player.getItems().get(java.lang.Long.parseLong(entry.javaSplit("|")[0])))) return true
            } catch (invalid: NumberFormatException) {
                /* Native parser rejects malformed requests. */
            }
        return false
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

