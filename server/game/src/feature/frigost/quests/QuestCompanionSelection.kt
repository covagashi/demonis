package feature.frigost.quests

import java.util.*
import feature.frigost.quests.QuestTransactionStore.*

/** A selected sign is un inventario asset, not un unpersisted sesión flag.
 * Selection exchanges bound sealed/activa signs atomically through the existing
 * objeto planner. No equipped slot, mutable objeto efecto or jugador opción is used. */
object QuestCompanionSelection {
    open class Sign {
        @JvmField var companion: Int = 0
        @JvmField var sealed: Int = 0
        @JvmField var active: Int = 0

        constructor()

        constructor(companion: Int, sealed: Int, active: Int) {
            this.companion = companion
            this.sealed = sealed
            this.active = active
        }
    }

    @JvmStatic
    fun validate(signs: List<out Sign>?) {
        if (signs == null || signs.isEmpty()) throw IllegalArgumentException("Missing companion signs")
        val ids = HashSet<Int>()
        val templates = HashSet<Int>()
        for (s in signs) if (s == null || s.companion <= 0 || s.sealed <= 0 || s.active <= 0 || !ids.add(s.companion) || !templates.add(s.sealed) || !templates.add(s.active)) throw IllegalArgumentException("Duplicate or invalid companion sign")
    }

    @JvmStatic
    fun selected(signs: List<out Sign>?, held: List<Item>): Sign? {
        validate(signs)
        var active: Sign? = null
        for (s in signs!!) {
            var own = 0
            for (item in held) if (item.template == s.active || item.template == s.sealed) {
                if (item.id <= 0 || item.position != -1 || item.quantity != 1 || ++own > 1) throw IllegalStateException("Invalid companion ownership")
                if (item.template == s.active) {
                    if (active != null) throw IllegalStateException("Multiple active companions")
                    active = s
                }
            }
        }
        return active
    }

    @JvmStatic
    fun toggle(signs: List<out Sign>?, held: List<Item>, guid: Long, factory: QuestItemPlanner.Factory): List<ItemChange> {
        val previous = selected(signs, held)
        var chosen: Sign? = null
        var exact: Item? = null
        for (item in held) if (item.id == guid) {
            if (exact != null) throw IllegalStateException("Duplicate item identity")
            exact = item
        }
        if (exact == null) throw IllegalStateException("Companion sign no longer owned")
        for (s in signs!!) if (s.sealed == exact.template || s.active == exact.template) chosen = s
        if (chosen == null) throw IllegalArgumentException("Not a companion sign")
        val debit = LinkedHashMap<Int, Long>()
        val credit = LinkedHashMap<Int, Long>()
        if (previous != null) {
            debit.put(previous.active, 1L); credit.put(previous.sealed, 1L)
        }
        if (previous !== chosen) {
            debit.put(chosen.sealed, 1L); credit.put(chosen.active, 1L)
        }
        return QuestItemPlanner.plan(held, debit, credit, factory)
    }
}
