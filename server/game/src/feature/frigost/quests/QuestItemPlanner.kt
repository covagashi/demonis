package feature.frigost.quests

import java.util.*
import feature.frigost.quests.QuestTransactionStore.Item
import feature.frigost.quests.QuestTransactionStore.ItemChange

/** Exacto resource accounting shared by misión hand-ins and ice-kama shops. */
object QuestItemPlanner {
    // Native GameObject.setQuantity clamps at 99,999. Never grant a larger pile.
    const val MAX_STACK = 99999

    fun interface Factory {
        fun create(mappedTemplate: Int, quantity: Int): Item?
    }

    @JvmStatic
    fun plan(inventory: Collection<Item>, take: Map<Int, Long>, give: Map<Int, Long>, factory: Factory): List<ItemChange> {
        return plan(inventory, take, Collections.emptyMap(), give, factory)
    }

    /** Consume server-selected GUIDs first; never substitute another item of the same template. */
    @JvmStatic
    fun plan(inventory: Collection<Item>, take: Map<Int, Long>, takeExact: Map<Long, Long>?, give: Map<Int, Long>, factory: Factory): List<ItemChange> {
        validateAmounts(take); validateAmounts(give)
        if (takeExact == null || takeExact.entries.any { e -> e.key == null || e.key <= 0 || e.value == null || e.value <= 0 || e.value > Int.MAX_VALUE }) throw IllegalArgumentException("Invalid exact item amount")
        val before = TreeMap<Long, Item>()
        val after = TreeMap<Long, Item>()
        for (i in inventory) {
            if (i == null || i.id <= 0 || i.quantity <= 0 || before.put(i.id, i.copy()) != null) throw IllegalArgumentException("Invalid inventory snapshot")
            after.put(i.id, i.copy())
        }
        for (e in takeExact.entries) {
            val item = after.get(e.key)
            if (item == null || item.position != -1 || item.quantity < e.value) throw IllegalStateException("Selected unequipped item unavailable")
            item.quantity -= Math.toIntExact(e.value); if (item.quantity == 0) after.remove(item.id)
        }
        for (e in take.entries) {
            var available = 0L
            for (i in after.values) if (i.template == e.key && i.position == -1) available = Math.addExact(available, i.quantity.toLong())
            if (available < e.value) throw IllegalStateException("Insufficient unequipped items")
            var left = e.value
            val it = after.values.iterator()
            while (it.hasNext() && left > 0) {
                val i = it.next(); if (i.template != e.key || i.position != -1) continue
                val amount = Math.min(left, i.quantity.toLong()).toInt(); i.quantity -= amount; left -= amount; if (i.quantity == 0) it.remove()
            }
        }
        val allocated = HashSet<Long>()
        for (e in give.entries) {
            var remaining = e.value
            while (remaining > 0) {
                val chunk = Math.min(MAX_STACK.toLong(), remaining).toInt(); remaining -= chunk
                val reward = factory.create(e.key, chunk)
                if (reward == null || reward.id <= 0 || before.containsKey(reward.id) || after.containsKey(reward.id) || !allocated.add(reward.id) || reward.template != e.key || reward.quantity != chunk || reward.position != -1 || reward.stats == null) throw IllegalStateException("Invalid generated reward item")
                var left = reward.quantity
                for (i in after.values) if (mergeable(i, reward)) {
                    val amount = Math.min(Math.max(0, MAX_STACK - i.quantity).toLong(), left.toLong()).toInt(); i.quantity += amount; left -= amount; if (left == 0) break
                }
                if (left > 0) {
                    reward.quantity = left; after.put(reward.id, reward)
                }
            }
        }
        val changes = ArrayList<ItemChange>()
        val ids = TreeSet(before.keys); ids.addAll(after.keys)
        for (id in ids) {
            val a = before.get(id); val b = after.get(id); if (a != null && b != null && a.quantity == b.quantity) continue
            val ch = ItemChange(); ch.before = a; ch.after = b; changes.add(ch)
        }
        return changes
    }

    private fun mergeable(a: Item, b: Item): Boolean = a.position == -1 && a.template == b.template && a.puit == b.puit && a.rarity == b.rarity && a.mimibiote == b.mimibiote && a.stats == b.stats

    private fun validateAmounts(amounts: Map<Int, Long>?) {
        if (amounts == null) throw IllegalArgumentException("Missing amounts")
        for (e in amounts.entries) if (e.key <= 0 || e.value == null || e.value <= 0 || e.value > Int.MAX_VALUE) throw IllegalArgumentException("Invalid item amount")
    }
}
