package feature.frigost.quests

import java.util.*
import feature.frigost.quests.QuestTransactionStore.Item

/** Estricto current Retro capture formato, not a modern monstruo ID or a template-only hand-in. */
object QuestSouls {
    @JvmStatic
    fun fullTemplate(id: Int): Boolean = id == 7010 || id == 10417 || id == 10418

    @JvmStatic
    fun contents(stats: String?): Map<Int, Int> {
        if (stats == null || stats.isEmpty() || stats.length > 4096) throw IllegalArgumentException("Missing soul contents")
        val rows = stats.javaSplit(",")
        if (rows.size > 8) throw IllegalArgumentException("Grupo capturado imposible")
        val result = LinkedHashMap<Int, Int>()
        for (row in rows) {
            // Fight.java writes 274#<decimal grade>#0#<hex native monster>.
            // Legacy libre-form strings require native normalización, never a permisiva misión parsea.
            val fields = row.javaSplit("#")
            if (fields.size != 4 || !fields[0].equals("274", ignoreCase = true) || !fields[1].matches(Regex("[1-5]")) || fields[2] != "0" || !fields[3].matches(Regex("[0-9a-fA-F]{1,8}"))) throw IllegalArgumentException("Unsupported soul contents")
            val monster = java.lang.Long.parseLong(fields[3], 16)
            if (monster <= 0 || monster > Integer.MAX_VALUE) throw IllegalArgumentException("Invalid captured monster")
            result.merge(monster.toInt(), 1) { a: Int, b: Int -> a + b }
        }
        return Collections.unmodifiableMap(result)
    }

    /** Smallest eligible server GUID; one whole stone, with all its captured creatures. */
    @JvmStatic
    fun select(inventory: Collection<Item?>, monster: Int, quantity: Long): Long {
        if (monster <= 0 || quantity < 1 || quantity > 8) throw IllegalArgumentException("Invalid soul requirement")
        var selected = 0L
        for (item in inventory) {
            if (item == null || item.id <= 0 || item.quantity <= 0 || item.position != -1 || !fullTemplate(item.template)) continue
            try {
                if (contents(item.stats).getOrDefault(monster, 0) >= quantity && (selected == 0L || item.id < selected)) selected = item.id
            } catch (unsupported: IllegalArgumentException) {
                /* Unusable stone is retained, not consumed or repaired. */
            }
        }
        return selected
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

