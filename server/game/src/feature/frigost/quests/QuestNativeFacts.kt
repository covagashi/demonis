package feature.frigost.quests

import client.Player
import `object`.GameObject
import quest.*
import java.util.*
import client.getQuestPersoByQuest

/** Authoritative native facts. Unknown mappings are rejected, including negations. */
class QuestNativeFacts(private val player: Player, private val catalog: QuestCatalog, private val states: Map<Int, QuestFlow.State>) : QuestFlow.Actor {

    private val expanding = HashSet<Int>()

    override fun itemCount(template: Int): Long {
        var count = 0L; for (i in player.getItems().values) if (i.getTemplate().getId() == template && i.getPosition() == -1) count = Math.addExact(count, i.getQuantity().toLong()); return count
    }

    override fun soulStone(monster: Int, quantity: Long): Long {
        val stones = ArrayList<QuestTransactionStore.Item>()
        for (item in player.getItems().values) if (item is `object`.entity.SoulStone) stones.add(QuestNativeBridge.snapshot(item))
        return QuestSouls.select(stones, monster, quantity)
    }

    override fun questComplete(mappedQuest: Int): Boolean {
        val s = states[mappedQuest]; if (s != null) return s.status == QuestFlow.Status.COMPLETE
        val q = Quest.getQuestById(mappedQuest); val nativeState = if (q == null) null else player.getQuestPersoByQuest(q)
        return nativeState != null && nativeState.isFinish
    }

    override fun questCompletedAt(mappedQuest: Int): Long {
        val state = states[mappedQuest]; return if (state != null && state.status == QuestFlow.Status.COMPLETE) state.completedAt else 0
    }

    override fun test(token: String, op: Char, a: List<Long>): Boolean {
        val value = a[0]
        when (token) {
            "PL" -> return QuestCriteria.compare(player.getLevel().toLong(), op, value)
            "Ps" -> return QuestCriteria.compare(player.get_align().toLong(), op, value)
            "Pa" -> return QuestCriteria.compare(player.getALvl().toLong(), op, value)
            "PZ" -> return QuestCriteria.compare(if (player.getAccount() != null && player.getAccount().isSubscribe()) 1L else 0L, op, value)
            "Qa", "Qf" -> {
                val id = QuestCatalog.mapped(catalog.questIds, value); val s = states[id]; val q = Quest.getQuestById(id); val n = if (q == null) null else player.getQuestPersoByQuest(q)
                val result = if (token == "Qf") questComplete(id) else if (s != null) s.status == QuestFlow.Status.ACTIVE else n != null && !n.isFinish
                return bool(result, op)
            }
            "Qo" -> {
                val id = QuestCatalog.mapped(catalog.objectiveIds, value); var active = false; var done = false
                for (d in catalog.quests) { val s = states[d.id]; if (s == null) continue
                    for (i in 0 until d.steps.size) for (o in d.steps[i].objectives) if (o.id == id) { done = s.progress.getOrDefault(id, 0L) >= o.quantity; active = !done && s.status == QuestFlow.Status.ACTIVE && s.step == i }
                }
                // 2.68: equality = activa, superiority = already completed.
                if (op == '=') return active; if (op == '!') return !active; if (op == '>') return done; if (op == '<') return !done; return false
            }
            "PO" -> {
                val id = QuestCatalog.mapped(catalog.itemIds, value); val equipped = player.getItems().values.any { i -> i.getTemplate().getId() == id && i.getPosition() != -1 }
                if (op == 'E') return equipped; if (op == 'X') return !equipped
                val count = if (QuestFollowerTemplates.gfx(id) > 0) QuestFollowers.owned(player, id) else itemCount(id)
                if (a.size == 1) return bool(count > 0, op)
                return QuestCriteria.compare(count, op, a[1])
            }
            "PJ" -> {
                val mapped = catalog.jobIds[Math.toIntExact(value)] ?: throw IllegalStateException("Job mapping absent")
                if (mapped.isEmpty()) throw IllegalStateException("Job mapping absent")
                val level = player.getMetiers().values.filter { j -> mapped.contains(j.template.id) }.map { j -> j.get_lvl() }.maxOrNull() ?: 0
                // Documented scale conversion: native oficios tope at 100, reference at 200.
                return QuestCriteria.compare(level * 2L, op, a[1])
            }
            "DD", "DH" -> {
                val template = QuestCatalog.mapped(catalog.itemIds, a[1])
                if (!catalog.timestampedTemplates.contains(template)) throw IllegalStateException("Certificate date mapping absent")
                val dates = ArrayList<String?>(); for (item in player.getItems().values) if (item.getTemplate().getId() == template && item.getPosition() == -1) dates.add(item.getTxtStat().get(kernel.Constant.STATS_DATE))
                return QuestCertificates.elapsed(dates, System.currentTimeMillis(), if (token == "DD") 86400000L else 3600000L, op, value)
            }
            "Sc" -> {
                val id = Math.toIntExact(value); val rule = catalog.staticCriteria[id]; if (rule == null || !expanding.add(id)) throw IllegalStateException("Static criterion absent/cyclic")
                try { return bool(QuestCriteria.parse(rule).evaluate(this), op) } finally { expanding.remove(id) }
            }
            // The unresolved fuente BT condición and other unknown criteria require un
            // explicit mapped implementation. Never adopt the cliente's true stub.
            else -> throw IllegalStateException("Criterion requires an explicit native adapter: " + token)
        }
    }

    companion object {
        private fun bool(result: Boolean, op: Char): Boolean { if (op == '=') return result; if (op == '!') return !result; throw IllegalArgumentException("Invalid boolean operator") }
    }
}
