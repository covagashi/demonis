package feature.frigost.quests

import java.util.*
import feature.frigost.quests.QuestFlow.Actor
import feature.frigost.quests.QuestFlow.CollectionSite
import feature.frigost.quests.QuestFlow.Definition
import feature.frigost.quests.QuestFlow.Event
import feature.frigost.quests.QuestFlow.Kind
import feature.frigost.quests.QuestFlow.Objective
import feature.frigost.quests.QuestFlow.PersonalDrop
import feature.frigost.quests.QuestFlow.Repeat
import feature.frigost.quests.QuestFlow.Reward
import feature.frigost.quests.QuestFlow.State
import feature.frigost.quests.QuestFlow.Status
import feature.frigost.quests.QuestFlow.Step
import feature.frigost.quests.QuestFlow.Transition
import feature.frigost.quests.QuestFlow.VictoryRequirement

/** Last confirmed estados, per live native Jugador. Capture requires no SQL lee.
 * This is not persistence: every earned evento is immediately written to outbox.
 * Populate se join/recovery and after each confirmed native/SQL commit. */
class QuestEventCapture(player: Int, account: Int) {
    private val states: MutableMap<Int, State> = LinkedHashMap()
    private val player: Int
    private val account: Int

    init {
        if (player <= 0 || account <= 0) throw IllegalArgumentException("Invalid owner")
        this.player = player; this.account = account
    }

    @Synchronized
    fun replace(current: Collection<State>) { states.clear(); for (s in current) remember(s) }

    @Synchronized
    fun remember(s: State?) { if (s == null || s.quest <= 0 || s.cycle <= 0) throw IllegalArgumentException("Invalid confirmed state"); states.put(s.quest, s.copy()) }

    @Synchronized
    fun escortAppearance(c: QuestCatalog, now: Long): String {
        val gfx = LinkedHashSet<Int>(); for (s in states.values) { val d = c.quest(s.quest); if (d != null && QuestEscorts.alive(d, s, now) && !QuestEscorts.active(d, s)!!.invisibleDelivery) gfx.add(QuestEscorts.active(d, s)!!.gfx) }
        val out = StringBuilder(); for (id in gfx) out.append(',').append(id).append("^100"); return out.toString()
    }

    @Synchronized
    fun appearance(catalog: QuestCatalog, ordinary: Int): Int {
        val skins = HashSet<Int>(); for (s in states.values) { val gfx = QuestAppearance.gfx(catalog.quest(s.quest), s); if (gfx > 0) skins.add(gfx) }
        // Conflicting misión cosmetics never arbitrarily override each other.
        return if (skins.size == 1) skins.iterator().next() else ordinary
    }

    @Synchronized
    fun capture(catalog: QuestCatalog, e: Event): List<QuestOutbox.Pending> {
        val result = ArrayList<QuestOutbox.Pending>()
        for (s in states.values) {
            val d = catalog.quest(s.quest); if (d == null || s.status != Status.ACTIVE || s.step >= d.steps.size) continue
            var relevant = d.steps[s.step].objectives.any { o -> o.kind == e.kind && (if (e.kind == Kind.KILL && !e.kills.isEmpty()) e.kills.containsKey(o.target) else o.target == e.target) && (o.map == 0 || o.map == e.map) && (o.maps.isEmpty() || o.maps.contains(e.map)) && s.progress.getOrDefault(o.id, 0L) < o.quantity }
            if (!relevant) relevant = d.steps[s.step].personalDrops.any { drop -> drop.accepts(e) && drop.prerequisiteMet(d.steps[s.step], s) && drop.pending(d.steps[s.step], s) }
            if (!relevant) relevant = d.steps[s.step].objectives.any { o -> s.progress.getOrDefault(o.id, 0L) < o.quantity && o.requiredVictories.any { v -> !s.victoryProofs.contains(v.key(o.id)) && v.accepts(e) } }
            if (!relevant) relevant = d.steps[s.step].collectionSites.any { site -> site.accepts(e) && site.prerequisiteMet(d.steps[s.step], s) && !s.collectedSites.contains(site.id) }
            val escortLoss = QuestEscorts.pending(d, s) && QuestEscorts.active(d, s)!!.lostOnCombat && !s.escortLost && (!QuestEscorts.active(d, s)!!.capturedDrop || s.escortStartedAt > 0)
            if (e.kind == Kind.COMBAT_START) relevant = escortLoss || d.steps[s.step].objectives.any { o -> o.attemptEncounter > 0 && o.attemptEncounter == e.encounter && o.map == e.map && s.progress.getOrDefault(o.id, 0L) < o.quantity }
            if (!relevant) continue
            val pending = QuestOutbox.Pending(); pending.player = player; pending.account = account; pending.quest = d.id; pending.cycle = s.cycle; pending.step = s.step; pending.event = e; result.add(pending)
            if (e.kind == Kind.COMBAT_START && escortLoss) { val route = QuestEscorts.active(d, s)!!; val loss = Event(); loss.key = e.key; loss.kind = e.kind; loss.map = e.map; loss.target = if (route.startsWithQuest || route.capturedDrop) route.endObjective else route.startObjective; loss.escortAnchor = s.escortGeneration; loss.encounter = e.encounter; loss.occurredAt = e.occurredAt; loss.fightRun = e.fightRun; pending.event = loss }
            else if (e.kind == Kind.COMBAT_START) {
                val objective = d.steps[s.step].objectives.first { o -> o.attemptEncounter > 0 && o.attemptEncounter == e.encounter && o.map == e.map && s.progress.getOrDefault(o.id, 0L) < o.quantity }
                val attempt = Event(); attempt.key = e.key; attempt.kind = e.kind; attempt.map = e.map; attempt.target = objective.id; attempt.encounter = e.encounter; attempt.occurredAt = e.occurredAt; attempt.fightRun = e.fightRun; pending.event = attempt
            }
        }
        return result
    }
}
