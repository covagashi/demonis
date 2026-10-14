package feature.frigost.quests

import feature.frigost.quests.QuestTransactionStore.*

/** Pure transacción boundary: no dependency se a connected native jugador. */
object QuestCosmeticMutation {
    @JvmStatic
    fun permits(m: Mutation, change: ItemChange, item: Item): Boolean {
        val items = m.items!!
        if (m.quest != 0 || m.next != null || m.xpDelta != 0L || m.kamasDelta != 0L || !m.key!!.startsWith("cosmetic-") || items.size != 2
            || change.before != null || item !== change.after || item.position != 22 || item.quantity != 1 || QuestCosmeticTemplates.gfx(item.template) == 0
            || "32b#1#0#0#0d0+1" != item.stats) return false
        for (debit in items) {
            val before = debit.before
            if (debit !== change && before != null && before.position == -1
                && QuestCosmeticTemplates.curse(before.template) == item.template
                && before.quantity - (debit.after?.quantity ?: 0) == 1
                && (debit.after == null || debit.after!!.position == -1)) return true
        }
        return false
    }
}
